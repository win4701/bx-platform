"use strict";

/*
====================================================
BXS NETWORK
QUEUE ENGINE
Version: 3.0.0
====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class QueueEngine extends EventEmitter {

    constructor(options = {}) {

        super();

        this.config =
            options.config || {};

        this.workers =
            options.workers || 4;

        this.maxRetries =
            options.maxRetries || 5;

        this.maxQueueSize =
            options.maxQueueSize || 100000;

        this.processing =
            false;

        this.paused =
            false;

        this.queue = [];

        this.activeJobs =
            new Map();

        this.completedJobs =
            0;

        this.failedJobs =
            0;

        this.metrics = {

            pushed: 0,

            processed: 0,

            failed: 0,

            retried: 0,

            dropped: 0,

            startedAt: null

        };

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

        this.processing = true;

        this.metrics.startedAt =
            Date.now();

        this.emit(
            "queue.started"
        );

        this.runWorkers();

        return true;

    }

    /*
    ==========================================
    STOP
    ==========================================
    */

    async stop() {

        this.processing = false;

        this.emit(
            "queue.stopped"
        );

        return true;

    }

    /*
    ==========================================
    PAUSE
    ==========================================
    */

    pause() {

        this.paused = true;

        this.emit(
            "queue.paused"
        );

        return true;

    }

    /*
    ==========================================
    RESUME
    ==========================================
    */

    resume() {

        this.paused = false;

        this.emit(
            "queue.resumed"
        );

        return true;

    }

    /*
    ==========================================
    PUSH
    ==========================================
    */

    async push(job = {}) {

        if (

            this.queue.length >=
            this.maxQueueSize

        ) {

            this.metrics.dropped++;

            throw new Error(
                "Queue full"
            );

        }

        const item = {

            id:
                crypto.randomUUID(),

            type:
                job.type ||

                "UNKNOWN",

            payload:
                job.payload ||

                job,

            priority:
                job.priority || 0,

            retries: 0,

            createdAt:
                Date.now(),

            status:
                "PENDING"

        };

        this.queue.push(
            item
        );

        this.queue.sort(

            (a, b) =>

                b.priority -
                a.priority

        );

        this.metrics.pushed++;

        this.emit(
            "job.queued",
            item
        );

        return item;

    }

    /*
    ==========================================
    POP
    ==========================================
    */

    pop() {

        if (

            this.queue.length === 0

        ) {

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

        for (

            let i = 0;

            i < this.workers;

            i++

        ) {

            this.workerLoop(
                i
            );
        }

    }

    /*
    ==========================================
    WORKER LOOP
    ==========================================
    */

    async workerLoop(
        workerId
    ) {

        while (

            this.processing

        ) {

            try {

                if (

                    this.paused

                ) {

                    await this.sleep(
                        1000
                    );

                    continue;
                }

                const job =
                    this.pop();

                if (!job) {

                    await this.sleep(
                        100
                    );

                    continue;
                }

                await this.executeJob(
                    job,
                    workerId
                );

            }

            catch (error) {

                this.metrics.failed++;

                this.emit(
                    "worker.error",
                    error
                );

            }

        }

    }

    /*
    ==========================================
    EXECUTE
    ==========================================
    */

    async executeJob(
        job,
        workerId
    ) {

        job.status =
            "PROCESSING";

        job.startedAt =
            Date.now();

        job.workerId =
            workerId;

        this.activeJobs.set(
            job.id,
            job
        );

        try {

            if (

                typeof job.payload
                    ?.execute ===
                "function"

            ) {

                await job.payload.execute();

            }

            job.status =
                "COMPLETED";

            job.completedAt =
                Date.now();

            this.completedJobs++;

            this.metrics.processed++;

            this.emit(
                "job.completed",
                job
            );

        }

        catch (error) {

            job.retries++;

            job.error =
                error.message;

            if (

                job.retries <=
                this.maxRetries

            ) {

                job.status =
                    "RETRY";

                this.metrics.retried++;

                this.queue.push(
                    job
                );

            }

            else {

                job.status =
                    "FAILED";

                this.failedJobs++;

                this.metrics.failed++;

                this.emit(
                    "job.failed",
                    {
                        job,
                        error
                    }
                );

            }

        }

        finally {

            this.activeJobs.delete(
                job.id
            );

        }

    }

    /*
    ==========================================
    FLUSH
    ==========================================
    */

    flush() {

        const count =
            this.queue.length;

        this.queue = [];

        return count;

    }

    /*
    ==========================================
    GET JOB
    ==========================================
    */

    getJob(
        jobId
    ) {

        return (

            this.activeJobs.get(
                jobId
            ) || null

        );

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

            this.activeJobs.values()

        );

    }

    /*
    ==========================================
    PENDING
    ==========================================
    */

    pending() {

        return this.queue;

    }

    /*
    ==========================================
    CLEAR FAILED
    ==========================================
    */

    clearFailed() {

        this.failedJobs = 0;

        return true;

    }

    /*
    ==========================================
    SLEEP
    ==========================================
    */

    sleep(
        ms
    ) {

        return new Promise(

            resolve =>

                setTimeout(
                    resolve,
                    ms
                )

        );

    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            workers:
                this.workers,

            queueSize:
                this.queue.length,

            activeJobs:
                this.activeJobs.size,

            completed:
                this.completedJobs,

            failed:
                this.failedJobs,

            pushed:
                this.metrics.pushed,

            processed:
                this.metrics.processed,

            retried:
                this.metrics.retried,

            dropped:
                this.metrics.dropped,

            uptime:

                this.metrics.startedAt

                    ? Date.now() -
                      this.metrics.startedAt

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

            online:
                this.processing,

            paused:
                this.paused,

            queueSize:
                this.queue.length,

            activeWorkers:
                this.activeJobs.size,

            completed:
                this.completedJobs,

            failed:
                this.failedJobs,

            timestamp:
                Date.now()

        };

    }

}

module.exports = QueueEngine;
