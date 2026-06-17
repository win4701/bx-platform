"use strict";

/*

BXS NETWORK
INCIDENT MANAGER
Version: 1.0.0

*/

const EventEmitter = require("events");
const crypto = require("crypto");

class IncidentManager extends EventEmitter {

constructor(config = {}) {

    super();

    this.config = config;

    this.incidents = new Map();

    this.statuses = {

        OPEN: "OPEN",

        INVESTIGATING:
            "INVESTIGATING",

        CONTAINED:
            "CONTAINED",

        RESOLVED:
            "RESOLVED",

        CLOSED:
            "CLOSED"

    };

}

/*
==========================================
CREATE INCIDENT
==========================================
*/

async createIncident(
    incident = {}
) {

    const record = {

        id:
            crypto.randomUUID(),

        type:
            incident.type ||
            "UNKNOWN",

        severity:
            incident.severity ||
            "MEDIUM",

        status:
            this.statuses.OPEN,

        source:
            incident.source ||
            "SYSTEM",

        details:
            incident.details ||
            {},

        createdAt:
            Date.now(),

        updatedAt:
            Date.now(),

        timeline: [

            {

                event:
                    "INCIDENT_CREATED",

                timestamp:
                    Date.now()

            }

        ]

    };

    this.incidents.set(
        record.id,
        record
    );

    this.emit(
        "incident.created",
        record
    );

    return record;

}

/*
==========================================
GET INCIDENT
==========================================
*/

getIncident(id) {

    return this.incidents.get(
        id
    );

}

/*
==========================================
UPDATE STATUS
==========================================
*/

updateStatus(
    id,
    status
) {

    const incident =
        this.incidents.get(
            id
        );

    if (!incident) {

        return null;

    }

    incident.status =
        status;

    incident.updatedAt =
        Date.now();

    incident.timeline.push({

        event:
            `STATUS_${status}`,

        timestamp:
            Date.now()

    });

    this.emit(

        "incident.updated",

        incident

    );

    return incident;

}

/*
==========================================
ADD EVENT
==========================================
*/

addEvent(
    id,
    event,
    metadata = {}
) {

    const incident =
        this.incidents.get(
            id
        );

    if (!incident) {

        return false;

    }

    incident.timeline.push({

        event,

        metadata,

        timestamp:
            Date.now()

    });

    incident.updatedAt =
        Date.now();

    return true;

}

/*
==========================================
CONTAIN
==========================================
*/

contain(
    id,
    action
) {

    const incident =
        this.updateStatus(

            id,

            this.statuses.CONTAINED

        );

    if (!incident) {

        return null;

    }

    incident.timeline.push({

        event:
            "CONTAINMENT_ACTION",

        action,

        timestamp:
            Date.now()

    });

    return incident;

}

/*
==========================================
RESOLVE
==========================================
*/

resolve(
    id,
    resolution
) {

    const incident =
        this.updateStatus(

            id,

            this.statuses.RESOLVED

        );

    if (!incident) {

        return null;

    }

    incident.resolution =
        resolution;

    incident.resolvedAt =
        Date.now();

    return incident;

}

/*
==========================================
CLOSE
==========================================
*/

close(id) {

    return this.updateStatus(

        id,

        this.statuses.CLOSED

    );

}

/*
==========================================
LIST
==========================================
*/

list() {

    return Array.from(

        this.incidents.values()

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

            incident.status !==
            this.statuses.CLOSED

    );

}

/*
==========================================
SEVERITY COUNTS
==========================================
*/

severityStatistics() {

    const stats = {

        LOW: 0,

        MEDIUM: 0,

        HIGH: 0,

        CRITICAL: 0

    };

    for (

        const incident of

        this.incidents.values()

    ) {

        stats[
            incident.severity
        ]++;

    }

    return stats;

}

/*
==========================================
EMERGENCY RESPONSE
==========================================
*/

emergencyResponse(
    incidentId
) {

    const incident =
        this.getIncident(
            incidentId
        );

    if (!incident) {

        return false;

    }

    this.emit(

        "incident.emergency",

        incident

    );

    return true;

}

/*
==========================================
HEALTH
==========================================
*/

health() {

    return {

        online: true,

        totalIncidents:

            this.incidents.size,

        openIncidents:

            this.openIncidents()
                .length,

        timestamp:
            Date.now()

    };

}

}

module.exports =
IncidentManager;
