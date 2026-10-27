"use strict";

/*
====================================================
BXS NETWORK
INCIDENT MANAGEMENT ENGINE
Version: 3.0.0
====================================================

Responsibilities:
- Create and manage security incidents.
- Control incident lifecycle.
- Track incident severity.
- Maintain event timelines.
- Handle emergency notifications.
- Enforce memory limits.
- Provide incident statistics.

====================================================
*/

const EventEmitter = require("events");
const crypto = require("crypto");

class IncidentManager extends EventEmitter {

    constructor(config = {}) {

        super();

        /*
        ==========================================
        CONFIGURATION
        ==========================================
        */

        this.config = config.INCIDENTS || config;

        this.maxIncidents =
            this.config.MAX_INCIDENTS ?? 50000;

        this.maxTimelineEvents =
            this.config.MAX_TIMELINE_EVENTS ?? 1000;

        this.retentionDays =
            this.config.RETENTION_DAYS ?? 365;

        this.autoCreate =
            this.config.AUTO_CREATE ?? true;

        this.autoEscalate =
            this.config.AUTO_ESCALATE ?? true;

        this.requireResolutionDetails =
            this.config.REQUIRE_RESOLUTION_DETAILS ?? true;

        /*
        ==========================================
        STORAGE
        ==========================================
        */

        this.incidents = new Map();

        /*
        ==========================================
        STATUSES
        ==========================================
        */

        this.statuses = Object.freeze({

            OPEN: "OPEN",

            INVESTIGATING: "INVESTIGATING",

            CONTAINED: "CONTAINED",

            RESOLVED: "RESOLVED",

            CLOSED: "CLOSED"

        });

        /*
        ==========================================
        SEVERITIES
        ==========================================
        */

        this.severities = Object.freeze({

            LOW: "LOW",

            MEDIUM: "MEDIUM",

            HIGH: "HIGH",

            CRITICAL: "CRITICAL"

        });

        /*
        ==========================================
        STATUS TRANSITIONS
        ==========================================
        */

        this.transitions = {

            OPEN: [
                "INVESTIGATING",
                "CONTAINED",
                "RESOLVED"
            ],

            INVESTIGATING: [
                "CONTAINED",
                "RESOLVED"
            ],

            CONTAINED: [
                "INVESTIGATING",
                "RESOLVED"
            ],

            RESOLVED: [
                "CLOSED"
            ],

            CLOSED: []

        };

        /*
        ==========================================
        STATISTICS
        ==========================================
        */

        this.stats = {

            created: 0,

            updated: 0,

            resolved: 0,

            closed: 0,

            emergencyEvents: 0,

            totalEvents: 0

        };

        this.validateConfig();
    }

    /*
    ==========================================
    CONFIGURATION VALIDATION
    ==========================================
    */

    validateConfig() {

        const positiveIntegers = [
            "maxIncidents",
            "maxTimelineEvents"
        ];

        for (const field of positiveIntegers) {

            if (
                !Number.isSafeInteger(this[field]) ||
                this[field] <= 0
            ) {
                throw new Error(
                    `Invalid incident configuration: ${field}`
                );
            }
        }

        if (
            !Number.isFinite(this.retentionDays) ||
            this.retentionDays <= 0
        ) {
            throw new Error(
                "Invalid incident retention period"
            );
        }

        const booleanFields = [
            "autoCreate",
            "autoEscalate",
            "requireResolutionDetails"
        ];

        for (const field of booleanFields) {

            if (typeof this[field] !== "boolean") {
                throw new Error(
                    `Invalid incident configuration: ${field}`
                );
            }
        }

        return true;
    }

    /*
    ==========================================
    INPUT VALIDATION
    ==========================================
    */

    validateIncidentInput(incident) {

        if (
            !incident ||
            typeof incident !== "object" ||
            Array.isArray(incident)
        ) {
            throw new TypeError(
                "Incident must be an object"
            );
        }

        if (
            incident.type !== undefined &&
            (
                typeof incident.type !== "string" ||
                !incident.type.trim()
            )
        ) {
            throw new Error(
                "Invalid incident type"
            );
        }

        if (
            incident.severity !== undefined &&
            !Object.prototype.hasOwnProperty.call(
                this.severities,
                incident.severity
            )
        ) {
            throw new Error(
                "Invalid incident severity"
            );
        }

        if (
            incident.source !== undefined &&
            (
                typeof incident.source !== "string" ||
                !incident.source.trim()
            )
        ) {
            throw new Error(
                "Invalid incident source"
            );
        }

        if (
            incident.details !== undefined &&
            (
                !incident.details ||
                typeof incident.details !== "object" ||
                Array.isArray(incident.details)
            )
        ) {
            throw new Error(
                "Incident details must be an object"
            );
        }

        return true;
    }

    /*
    ==========================================
    SAFE DATA CLONING
    ==========================================
    */

    cloneData(value) {

        if (value === undefined) {
            return undefined;
        }

        try {

            return structuredClone(value);

        } catch {

            throw new Error(
                "Incident data must be structured-cloneable"
            );
        }
    }

    /*
    ==========================================
    TIMELINE MANAGEMENT
    ==========================================
    */

    appendTimeline(incident, event, metadata = {}) {

        const entry = {

            id: crypto.randomUUID(),

            event,

            metadata: this.cloneData(metadata),

            timestamp: Date.now()

        };

        incident.timeline.push(entry);

        if (
            incident.timeline.length >
            this.maxTimelineEvents
        ) {

            const excess =
                incident.timeline.length -
                this.maxTimelineEvents;

            incident.timeline.splice(0, excess);
        }

        incident.updatedAt = entry.timestamp;

        this.stats.totalEvents++;

        return entry;
    }

    /*
    ==========================================
    CAPACITY MANAGEMENT
    ==========================================
    */

    makeRoom() {

        if (this.incidents.size < this.maxIncidents) {
            return true;
        }

        const removable = Array.from(
            this.incidents.values()
        )
            .filter(incident =>
                incident.status === "CLOSED"
            )
            .sort((a, b) =>
                a.updatedAt - b.updatedAt
            );

        if (removable.length === 0) {
            return false;
        }

        this.incidents.delete(removable[0].id);

        this.emit(
            "incident.evicted",
            {
                id: removable[0].id,
                reason: "CAPACITY_LIMIT",
                timestamp: Date.now()
            }
        );

        return true;
    }

    /*
    ==========================================
    CREATE INCIDENT
    ==========================================
    */

    async createIncident(incident = {}) {

        this.validateIncidentInput(incident);

        if (!this.autoCreate) {
            throw new Error(
                "Automatic incident creation is disabled"
            );
        }

        if (!this.makeRoom()) {
            throw new Error(
                "Maximum incident capacity reached"
            );
        }

        const now = Date.now();

        const record = {

            id: crypto.randomUUID(),

            type: incident.type || "UNKNOWN",

            severity:
                incident.severity || "MEDIUM",

            status: this.statuses.OPEN,

            source: incident.source || "SYSTEM",

            details: this.cloneData(
                incident.details || {}
            ),

            createdAt: now,

            updatedAt: now,

            resolvedAt: null,

            closedAt: null,

            resolution: null,

            timeline: []

        };

        this.appendTimeline(
            record,
            "INCIDENT_CREATED",
            {
                type: record.type,
                severity: record.severity,
                source: record.source
            }
        );

        this.incidents.set(
            record.id,
            record
        );

        this.stats.created++;

        this.emit(
            "incident.created",
            this.cloneData(record)
        );

        if (record.severity === "CRITICAL") {

            this.emit(
                "incident.critical",
                this.cloneData(record)
            );
        }

        return this.cloneData(record);
    }

    /*
    ==========================================
    GET INCIDENT
    ==========================================
    */

    getIncident(id) {

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        return this.cloneData(incident);
    }

    /*
    ==========================================
    UPDATE STATUS
    ==========================================
    */

    updateStatus(id, status) {

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        if (
            !Object.prototype.hasOwnProperty.call(
                this.statuses,
                status
            )
        ) {
            throw new Error(
                "Invalid incident status"
            );
        }

        if (incident.status === status) {
            return this.cloneData(incident);
        }

        const allowed =
            this.transitions[incident.status] || [];

        if (!allowed.includes(status)) {
            throw new Error(
                `Invalid incident transition: ${incident.status} -> ${status}`
            );
        }

        const previousStatus = incident.status;

        incident.status = status;

        this.appendTimeline(
            incident,
            `STATUS_${status}`,
            {
                previousStatus,
                newStatus: status
            }
        );

        if (status === "RESOLVED") {

            incident.resolvedAt = Date.now();

            this.stats.resolved++;
        }

        if (status === "CLOSED") {

            incident.closedAt = Date.now();

            this.stats.closed++;
        }

        this.stats.updated++;

        const result = this.cloneData(incident);

        this.emit(
            "incident.updated",
            result
        );

        this.emit(
            "incident.status.changed",
            {
                id,
                previousStatus,
                newStatus: status,
                timestamp: Date.now()
            }
        );

        return result;
    }

    /*
    ==========================================
    START INVESTIGATION
    ==========================================
    */

    investigate(id, details = {}) {

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        const updated = this.updateStatus(
            id,
            this.statuses.INVESTIGATING
        );

        this.addEvent(
            id,
            "INVESTIGATION_STARTED",
            details
        );

        return this.getIncident(id);
    }

    /*
    ==========================================
    ADD EVENT
    ==========================================
    */

    addEvent(id, event, metadata = {}) {

        const incident = this.incidents.get(id);

        if (!incident) {
            return false;
        }

        if (
            typeof event !== "string" ||
            !event.trim()
        ) {
            throw new Error(
                "Invalid incident event"
            );
        }

        if (
            !metadata ||
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new Error(
                "Invalid event metadata"
            );
        }

        this.appendTimeline(
            incident,
            event,
            metadata
        );

        this.stats.updated++;

        const result = this.cloneData(incident);

        this.emit(
            "incident.event",
            {
                incidentId: id,
                event,
                timestamp: Date.now()
            }
        );

        return result;
    }

    /*
    ==========================================
    CONTAIN
    ==========================================
    */

    contain(id, action) {

        if (
            typeof action !== "string" ||
            !action.trim()
        ) {
            throw new Error(
                "Containment action is required"
            );
        }

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        const updated = this.updateStatus(
            id,
            this.statuses.CONTAINED
        );

        this.addEvent(
            id,
            "CONTAINMENT_ACTION",
            { action }
        );

        const result = this.getIncident(id);

        this.emit(
            "incident.contained",
            result
        );

        return result;
    }

    /*
    ==========================================
    ESCALATE
    ==========================================
    */

    escalate(id, severity, reason = "") {

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        if (
            !Object.prototype.hasOwnProperty.call(
                this.severities,
                severity
            )
        ) {
            throw new Error(
                "Invalid incident severity"
            );
        }

        const levels = [
            "LOW",
            "MEDIUM",
            "HIGH",
            "CRITICAL"
        ];

        const currentIndex =
            levels.indexOf(incident.severity);

        const nextIndex =
            levels.indexOf(severity);

        if (
            !this.autoEscalate &&
            nextIndex > currentIndex
        ) {
            throw new Error(
                "Automatic incident escalation is disabled"
            );
        }

        if (nextIndex <= currentIndex) {
            throw new Error(
                "Escalation must increase severity"
            );
        }

        const previousSeverity = incident.severity;

        incident.severity = severity;

        this.appendTimeline(
            incident,
            "INCIDENT_ESCALATED",
            {
                previousSeverity,
                newSeverity: severity,
                reason
            }
        );

        this.stats.updated++;

        const result = this.cloneData(incident);

        this.emit(
            "incident.escalated",
            result
        );

        if (severity === "CRITICAL") {

            this.emit(
                "incident.critical",
                result
            );
        }

        return result;
    }

    /*
    ==========================================
    RESOLVE
    ==========================================
    */

    resolve(id, resolution) {

        if (
            this.requireResolutionDetails &&
            (
                typeof resolution !== "string" ||
                !resolution.trim()
            )
        ) {
            throw new Error(
                "Resolution details are required"
            );
        }

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        const updated = this.updateStatus(
            id,
            this.statuses.RESOLVED
        );

        incident.resolution =
            resolution || "Resolved";

        this.appendTimeline(
            incident,
            "INCIDENT_RESOLUTION",
            {
                resolution: incident.resolution
            }
        );

        return this.getIncident(id);
    }

    /*
    ==========================================
    CLOSE
    ==========================================
    */

    close(id) {

        const incident = this.incidents.get(id);

        if (!incident) {
            return null;
        }

        if (incident.status !== "RESOLVED") {

            throw new Error(
                "Incident must be resolved before closing"
            );
        }

        const result = this.updateStatus(
            id,
            this.statuses.CLOSED
        );

        this.emit(
            "incident.closed",
            result
        );

        return result;
    }

    /*
    ==========================================
    LIST INCIDENTS
    ==========================================
    */

    list(options = {}) {

        let records = Array.from(
            this.incidents.values()
        );

        if (options.status) {

            records = records.filter(
                incident =>
                    incident.status === options.status
            );
        }

        if (options.severity) {

            records = records.filter(
                incident =>
                    incident.severity === options.severity
            );
        }

        if (options.type) {

            records = records.filter(
                incident =>
                    incident.type === options.type
            );
        }

        records.sort(
            (a, b) => b.createdAt - a.createdAt
        );

        if (options.limit !== undefined) {

            if (
                !Number.isInteger(options.limit) ||
                options.limit < 0
            ) {
                throw new Error(
                    "Invalid incident list limit"
                );
            }

            records = options.limit === 0
                ? []
                : records.slice(0, options.limit);
        }

        return records.map(
            incident => this.cloneData(incident)
        );
    }

    /*
    ==========================================
    OPEN INCIDENTS
    ==========================================
    */

    openIncidents() {

        return this.list().filter(
            incident =>
                incident.status !== "CLOSED" &&
                incident.status !== "RESOLVED"
        );
    }

    /*
    ==========================================
    SEVERITY STATISTICS
    ==========================================
    */

    severityStatistics() {

        const stats = {

            LOW: 0,

            MEDIUM: 0,

            HIGH: 0,

            CRITICAL: 0

        };

        for (const incident of this.incidents.values()) {

            stats[incident.severity]++;
        }

        return stats;
    }

    /*
    ==========================================
    STATUS STATISTICS
    ==========================================
    */

    statusStatistics() {

        const stats = {

            OPEN: 0,

            INVESTIGATING: 0,

            CONTAINED: 0,

            RESOLVED: 0,

            CLOSED: 0

        };

        for (const incident of this.incidents.values()) {

            stats[incident.status]++;
        }

        return stats;
    }

    /*
    ==========================================
    EMERGENCY RESPONSE
    ==========================================
    */

    emergencyResponse(incidentId) {

        const incident = this.incidents.get(incidentId);

        if (!incident) {
            return false;
        }

        const result = this.cloneData(incident);

        this.stats.emergencyEvents++;

        this.appendTimeline(
            incident,
            "EMERGENCY_RESPONSE_TRIGGERED",
            {
                severity: incident.severity
            }
        );

        this.emit(
            "incident.emergency",
            this.cloneData(incident)
        );

        return true;
    }

    /*
    ==========================================
    RETENTION CLEANUP
    ==========================================
    */

    cleanup() {

        const cutoff =
            Date.now() -
            this.retentionDays * 24 * 60 * 60 * 1000;

        let removed = 0;

        for (const [id, incident] of this.incidents) {

            if (
                incident.status === "CLOSED" &&
                incident.updatedAt < cutoff
            ) {

                this.incidents.delete(id);

                removed++;
            }
        }

        if (removed > 0) {

            this.emit(
                "incident.cleanup",
                {
                    removed,
                    timestamp: Date.now()
                }
            );
        }

        return removed;
    }

    /*
    ==========================================
    STATISTICS
    ==========================================
    */

    statistics() {

        return {

            ...this.stats,

            totalIncidents: this.incidents.size,

            openIncidents: this.openIncidents().length,

            severity: this.severityStatistics(),

            status: this.statusStatistics(),

            maxIncidents: this.maxIncidents,

            timestamp: Date.now()

        };
    }

    /*
    ==========================================
    HEALTH
    ==========================================
    */

    health() {

        return {

            online: true,

            version: "3.0.0",

            totalIncidents: this.incidents.size,

            openIncidents: this.openIncidents().length,

            maxIncidents: this.maxIncidents,

            timelineLimit: this.maxTimelineEvents,

            timestamp: Date.now()

        };
    }

}

/*
====================================================
EXPORT
====================================================
*/

module.exports = IncidentManager;
