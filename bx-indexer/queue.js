
"use strict";

/*
====================================================
BXS NETWORK
QUEUE ENGINE
Version: 4.2.0
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class QueueEngine extends EventEmitter {

    constructor(options = {}) {
        super();

        this.config = options.config || {};

        const queueConfig =
            this.config.QUEUE || {};

        this.workers =
            options.workers ??
            queueConfig.WORKERS ??
            4;

        this.maxRetries =
            options.maxRetries ??
            queueConfig.MAX_RETRIES ??
            5;

        this.maxQueueSize =
            options.maxQueueSize ??
            queueConfig.MAX_SIZE ??
            100000;

        this.retryDelay =
            options.retryDelay ??
            queueConfig.RETRY_DELAY ??
            2000;

        this.jobTimeout =
            options.jobTimeout ??
            queueConfig.JOB_TIMEOUT ??
            30000;

        this.processing = false;
        this.paused = false;
        this.stopping = false;

        this.queue = [];
        this.activeJobs = new Map();

        this.workerPromises = [];

        this.completedJobs = 0;
        this.failedJobs = 0;

        this.sequence = 0;

        this.metrics = {
            pushed: 0,
            processed: 0,
            failed: 0,
            retried: 0,
            dropped: 0,

            startedAt: null,
            stoppedAt: null
        };

        this.validateConfiguration();
    }

    /*
    ==========================================
    CONFIGURATION
    ==========================================
    */

    validateConfiguration() {
        const positiveInteger = value =>
            Number.isSafeInteger(value) && value > 0;

        const nonNegativeInteger = value =>
            Number.isSafeInteger(value) && value >= 0;

        if (!positiveInteger(this.workers)) {
            throw new Error(
                "Queue workers must be a positive integer."
            );
        }

        if (!positiveInteger(this.maxQueueSize)) {
            throw new Error(
                "Queue maxQueueSize must be a positive integer."
            );
        }

        if (!nonNegativeInteger(this.maxRetries)) {
            throw new Error(
                "Queue maxRetries must be a non-negative integer."
            );
        }

        if (!nonNegativeInteger(this.retryDelay)) {
            throw new Error(
                "Queue retryDelay must be a non-negative integer."
            );
        }

        if (!positiveInteger(this.jobTimeout)) {
            throw new Error(
                "Queue jobTimeout must be a positive integer."
            );
        }
    }

    /*
    ==========================================
    START
    ==========================================
    */

    async start() {
        if (this.processing) {
            return true;
        }

        if (this.stopping) {
            throw new Error(
                "Queue is currently stopping."
            );
        }

        this.processing = true;
        this.paused = false;

        this.metrics.startedAt = Date.now();
        this.metrics.stoppedAt = null;

        this.emit("queue.started", {
            timestamp: this.metrics.startedAt
        });

        this.workerPromises = [];

        for (
            let workerId = 0;
            workerId < this.workers;
            workerId++
        ) {
            this.workerPromises.push(
                this.workerLoop(workerId)
            );
        }

        return true;
    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {
        if (!this.processing && !this.stopping) {
            return true;
        }

        this.stopping = true;
        this.processing = false;

        /*
         * Workers finish their active jobs.
         * Pending jobs remain queued for a later start.
         */

        await Promise.allSettled(
            this.workerPromises
        );

        this.workerPromises = [];

        this.stopping = false;
        this.paused = false;

        this.metrics.stoppedAt = Date.now();

        this.emit("queue.stopped", {
            timestamp: this.metrics.stoppedAt,
            pending: this.queue.length
        });

        return true;
    }

    /*
    ==========================================
    PAUSE
    ==========================================
    */

    pause() {
        if (!this.processing || this.paused) {
            return false;
        }

        this.paused = true;

        this.emit("queue.paused", {
            timestamp: Date.now()
        });

        return true;
    }

    /*
    ==========================================
    RESUME
    ==========================================
    */

    resume() {
        if (!this.processing || !this.paused) {
            return false;
        }

        this.paused = false;

        this.emit("queue.resumed", {
            timestamp: Date.now()
        });

        return true;
    }

    /*
    ==========================================
    PRIORITY
    ==========================================
    */

    normalizePriority(priority) {
        if (priority === undefined || priority === null) {
            return 0;
        }

        if (
            typeof priority !== "number" ||
            !Number.isFinite(priority)
        ) {
            throw new Error(
                "Job priority must be a finite number."
            );
        }

        return priority;
    }

    /*
    ==========================================
    PUSH
    ==========================================
    */

    async push(job = {}) {
        if (
            !job ||
            typeof job !== "object" ||
            Array.isArray(job)
        ) {
            throw new Error("Invalid job object.");
        }

        if (this.queue.length >= this.maxQueueSize) {
            this.metrics.dropped++;

            throw new Error("Queue full");
        }

        const priority =
            this.normalizePriority(job.priority);

        const item = {
            id: crypto.randomUUID(),

            type:
                typeof job.type === "string" && job.type
                    ? job.type
                    : "UNKNOWN",

            payload:
                job.payload !== undefined
                    ? job.payload
                    : job,

            priority,

            retries: 0,

            createdAt: Date.now(),

            startedAt: null,
            completedAt: null,

            workerId: null,

            status: "PENDING",

            error: null,

            sequence: this.sequence++
        };

        this.insertJob(item);

        this.metrics.pushed++;

        this.emit("job.queued", {
            ...item
        });

        return {
            ...item
        };
    }

    /*
    ==========================================
    INSERT JOB
    ==========================================
    */

    insertJob(job) {
        this.queue.push(job);

        this.queue.sort((a, b) => {
            if (a.priority !== b.priority) {
                return b.priority - a.priority;
            }

            return a.sequence - b.sequence;
        });
    }

    /*
    ==========================================
    POP
    ==========================================
    */

    pop() {
        if (this.queue.length === 0) {
            return null;
        }

        return this.queue.shift();
    }

    /*
    ==========================================
    WORKERS
    ==========================================
    */

    async runWorkers() {
        if (!this.processing || this.workerPromises.length > 0) {
            return false;
        }

        this.workerPromises = [];

        for (
            let workerId = 0;
            workerId < this.workers;
            workerId++
        ) {
            this.workerPromises.push(
                this.workerLoop(workerId)
            );
        }

        return true;
    }

    /*
    ==========================================
    WORKER LOOP
    ==========================================
    */

    async workerLoop(workerId) {
        while (this.processing) {
            try {
                if (this.paused) {
                    await this.sleep(100);
                    continue;
                }

                const job = this.pop();

                if (!job) {
                    await this.sleep(100);
                    continue;
                }

                await this.executeJob(
                    job,
                    workerId
                );

            } catch (error) {
                this.emit("worker.error", {
                    workerId,
                    message: error.message,
                    timestamp: Date.now()
                });
            }
        }
    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async executeJob(job, workerId) {
        job.status = "PROCESSING";
        job.startedAt = Date.now();
        job.workerId = workerId;

        this.activeJobs.set(
            job.id,
            job
        );

        this.emit("job.started", {
            ...job
        });

        try {
            if (
                typeof job.payload?.execute === "function"
            ) {
                await job.payload.execute();
            }

            job.status = "COMPLETED";
            job.completedAt = Date.now();
            job.error = null;

            this.completedJobs++;
            this.metrics.processed++;

            this.emit("job.completed", {
                ...job
            });

        } catch (error) {
            await this.handleJobFailure(
                job,
                error
            );

        } finally {
            this.activeJobs.delete(job.id);
        }
    }

    /*
    ==========================================
    FAILURE / RETRY
    ==========================================
    */

    async handleJobFailure(job, error) {
        job.retries++;

        job.error =
            error && error.message
                ? error.message
                : String(error);

        if (job.retries <= this.maxRetries) {
            job.status = "RETRY";

            this.metrics.retried++;

            this.emit("job.retry", {
                ...job
            });

            if (this.retryDelay > 0) {
                await this.sleep(this.retryDelay);
            }

            /*
             * A stopped queue retains retryable jobs.
             */

            if (!this.processing || this.stopping) {
                job.status = "PENDING";
                this.insertJob(job);
                return;
            }

            this.insertJob(job);

            this.emit("job.requeued", {
                ...job
            });

            return;
        }

        job.status = "FAILED";
        job.completedAt = Date.now();

        this.failedJobs++;
        this.metrics.failed++;

        this.emit("job.failed", {
            job: { ...job },
            error
        });
    }

    /*
    ==========================================
    FLUSH
    ==========================================
    */

    flush() {
        const count = this.queue.length;

        this.queue = [];

        this.emit("queue.flushed", {
            count,
            timestamp: Date.now()
        });

        return count;
    }

    /*
    ==========================================
    GET JOB
    ==========================================
    */

    getJob(jobId) {
        const active =
            this.activeJobs.get(jobId);

        if (active) {
            return { ...active };
        }

        const pending =
            this.queue.find(
                job => job.id === jobId
            );

        return pending
            ? { ...pending }
            : null;
    }

    /*
    ==========================================
    SIZE
    ==========================================
    */

    size() {
        return this.queue.length;
    }

    /*
    ==========================================
    ACTIVE
    ==========================================
    */

    active() {
        return Array.from(
            this.activeJobs.values(),
            job => ({ ...job })
        );
    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {
        return this.queue.map(
            job => ({ ...job })
        );
    }

    /*
    ==========================================
    CLEAR FAILED COUNTER
    ==========================================
    */

    clearFailed() {
        this.failedJobs = 0;
        this.metrics.failed = 0;

        return true;
    }

    /*
    ==========================================
    SLEEP
    ==========================================
    */

    sleep(ms) {
        return new Promise(resolve => {
            setTimeout(resolve, ms);
        });
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {
        return {
            workers: this.workers,

            running: this.processing,
            paused: this.paused,
            stopping: this.stopping,

            queueSize: this.queue.length,
            activeJobs: this.activeJobs.size,

            completed: this.completedJobs,
            failed: this.failedJobs,

            pushed: this.metrics.pushed,
            processed: this.metrics.processed,

            retried: this.metrics.retried,
            dropped: this.metrics.dropped,

            startedAt: this.metrics.startedAt,
            stoppedAt: this.metrics.stoppedAt,

            uptime:
                this.metrics.startedAt
                    ? Math.max(
                        0,
                        (
                            this.metrics.stoppedAt ||
                            Date.now()
                        ) - this.metrics.startedAt
                    )
                    : 0
        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {
        return {
            online: this.processing,

            paused: this.paused,
            stopping: this.stopping,

            queueSize: this.queue.length,
            activeWorkers: this.activeJobs.size,

            completed: this.completedJobs,
            failed: this.failedJobs,

            timestamp: Date.now()
        };
    }
}

module.exports = QueueEngine;
