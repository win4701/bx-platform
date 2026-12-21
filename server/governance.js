import { createRequire } from "module";
const require = createRequire(import.meta.url);
// server/governance.js
"use strict";

import express from "express";
import crypto from "crypto";

const router = express.Router();

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

const PROPOSAL_STATUSES = new Set([
  "draft",
  "pending",
  "active",
  "passed",
  "rejected",
  "executed",
  "cancelled",
  "expired",
]);

const VOTE_CHOICES = new Set(["for", "against", "abstain"]);

let proposalStore = null;
let voteStore = null;
let memberStore = null;
let auditLogger = null;
let governanceExecutor = null;

class GovernanceError extends Error {
  constructor(message, statusCode = 400, code = "GOVERNANCE_ERROR") {
    super(message);
    this.name = "GovernanceError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function initialize(options = {}) {
  if (options.proposalStore !== undefined) {
    proposalStore = options.proposalStore;
  }

  if (options.voteStore !== undefined) {
    voteStore = options.voteStore;
  }

  if (options.memberStore !== undefined) {
    memberStore = options.memberStore;
  }

  if (options.auditLogger !== undefined) {
    auditLogger = options.auditLogger;
  }

  if (options.governanceExecutor !== undefined) {
    governanceExecutor = options.governanceExecutor;
  }

  return undefined;
}

function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}

function requireProposalStore() {
  if (!proposalStore) {
    throw new GovernanceError(
      "Proposal storage has not been initialized",
      503,
      "PROPOSAL_STORE_UNAVAILABLE"
    );
  }

  return proposalStore;
}

function getUserId(req) {
  return req.user?.id || req.user?.userId || req.user?.sub || null;
}

function requireUser(req) {
  const userId = getUserId(req);

  if (!userId) {
    throw new GovernanceError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  return userId;
}

function requireAdmin(req) {
  const roles = Array.isArray(req.user?.roles)
    ? req.user.roles
    : [req.user?.role].filter(Boolean);

  if (!roles.includes("admin")) {
    throw new GovernanceError(
      "Administrator permission required",
      403,
      "FORBIDDEN"
    );
  }
}

function validateId(value, field = "id") {
  if (typeof value !== "string" || !value.trim()) {
    throw new GovernanceError(`Invalid ${field}`, 400, "INVALID_ID");
  }

  return value.trim();
}

function validateText(value, field, maxLength = 200) {
  if (typeof value !== "string") {
    throw new GovernanceError(`${field} must be a string`);
  }

  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new GovernanceError(
      `${field} must be between 1 and ${maxLength} characters`
    );
  }

  return normalized;
}

function parsePagination(query) {
  const rawPage = Number.parseInt(query.page, 10);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 1000000) : 1;
  const requestedLimit =
    Number.parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE;
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, requestedLimit));

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

function sanitizeProposal(proposal) {
  if (!proposal || typeof proposal !== "object") {
    return proposal;
  }

  const {
    privateKey,
    secret,
    credentials,
    signingPayload,
    rawTransaction,
    ...safeProposal
  } = proposal;

  return safeProposal;
}

function sanitizeVote(vote) {
  if (!vote || typeof vote !== "object") {
    return vote;
  }

  const {
    privateKey,
    secret,
    credentials,
    signingPayload,
    ...safeVote
  } = vote;

  return safeVote;
}

async function recordAudit(action, req, details = {}) {
  if (!auditLogger) return;

  const event = {
    action,
    actorId: getUserId(req),
    resource: "governance",
    requestId: req.id || req.requestId || null,
    ip: req.ip,
    timestamp: new Date().toISOString(),
    details,
  };

  try {
    if (typeof auditLogger === "function") {
      await auditLogger(event);
    } else if (typeof auditLogger.record === "function") {
      await auditLogger.record(event);
    } else if (typeof auditLogger.log === "function") {
      await auditLogger.log(event);
    }
  } catch (error) {
    console.error("[governance] Audit logging failed:", error.message);
  }
}

function normalizeProposalInput(input, partial = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new GovernanceError("Request body must be an object");
  }

  const allowed = [
    "title",
    "description",
    "category",
    "payload",
    "startAt",
    "endAt",
  ];

  for (const key of Object.keys(input)) {
    if (!allowed.includes(key)) {
      throw new GovernanceError(`Field '${key}' is not allowed`);
    }
  }

  const result = {};

  if (!partial || input.title !== undefined) {
    result.title = validateText(input.title, "title", 160);
  }

  if (!partial || input.description !== undefined) {
    result.description = validateText(
      input.description,
      "description",
      10000
    );
  }

  if (input.category !== undefined) {
    result.category = validateText(input.category, "category", 80);
  } else if (!partial) {
    result.category = "general";
  }

  if (input.payload !== undefined) {
    if (
      !input.payload ||
      typeof input.payload !== "object" ||
      Array.isArray(input.payload)
    ) {
      throw new GovernanceError("payload must be an object");
    }

    if (
      Buffer.byteLength(JSON.stringify(input.payload), "utf8") > 32768
    ) {
      throw new GovernanceError("payload exceeds the maximum size");
    }

    result.payload = input.payload;
  }

  let startAt;
  let endAt;

  if (input.startAt !== undefined) {
    startAt = new Date(input.startAt);

    if (Number.isNaN(startAt.getTime())) {
      throw new GovernanceError("startAt must be a valid date");
    }

    result.startAt = startAt.toISOString();
  }

  if (input.endAt !== undefined) {
    endAt = new Date(input.endAt);

    if (Number.isNaN(endAt.getTime())) {
      throw new GovernanceError("endAt must be a valid date");
    }

    result.endAt = endAt.toISOString();
  }

  if (result.startAt && result.endAt) {
    if (new Date(result.endAt) <= new Date(result.startAt)) {
      throw new GovernanceError("endAt must be after startAt");
    }
  }

  return result;
}

async function createProposal(input, creatorId) {
  const store = requireProposalStore();

  if (!creatorId) {
    throw new GovernanceError(
      "Authentication required",
      401,
      "UNAUTHORIZED"
    );
  }

  if (typeof store.create !== "function") {
    throw new GovernanceError(
      "Proposal store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const normalized = normalizeProposalInput(input);
  const now = new Date().toISOString();

  const proposal = {
    id: crypto.randomUUID(),
    creatorId,
    ...normalized,
    status: "draft",
    votesFor: 0,
    votesAgainst: 0,
    votesAbstain: 0,
    totalVotingPower: "0",
    createdAt: now,
    updatedAt: now,
  };

  const created = await store.create(proposal);

  return sanitizeProposal(created || proposal);
}

async function getProposalById(proposalId) {
  const store = requireProposalStore();
  const id = validateId(proposalId, "proposalId");

  if (typeof store.findById !== "function") {
    throw new GovernanceError(
      "Proposal store does not implement findById()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const proposal = await store.findById(id);

  if (!proposal) {
    throw new GovernanceError(
      "Proposal not found",
      404,
      "PROPOSAL_NOT_FOUND"
    );
  }

  return sanitizeProposal(proposal);
}

async function listProposals(options = {}) {
  const store = requireProposalStore();

  if (typeof store.list !== "function") {
    throw new GovernanceError(
      "Proposal store does not implement list()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const result = await store.list(options);

  if (Array.isArray(result)) {
    return {
      items: result.map(sanitizeProposal),
      total: result.length,
    };
  }

  return {
    items: Array.isArray(result?.items)
      ? result.items.map(sanitizeProposal)
      : [],
    total: Number.isFinite(result?.total) ? result.total : 0,
  };
}

async function castVote(proposalId, voterId, choice) {
  const proposals = requireProposalStore();

  if (!voteStore) {
    throw new GovernanceError(
      "Vote storage has not been initialized",
      503,
      "VOTE_STORE_UNAVAILABLE"
    );
  }

  if (typeof voteStore.create !== "function") {
    throw new GovernanceError(
      "Vote store does not implement create()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  if (typeof voteStore.findByProposalAndVoter !== "function") {
    throw new GovernanceError(
      "Vote store must implement findByProposalAndVoter()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  if (!VOTE_CHOICES.has(choice)) {
    throw new GovernanceError(
      "Vote must be for, against, or abstain"
    );
  }

  const proposalIdValue = validateId(proposalId, "proposalId");
  const proposal = await getProposalById(proposalIdValue);

  if (proposal.status !== "active") {
    throw new GovernanceError(
      "Proposal is not open for voting",
      409,
      "VOTING_CLOSED"
    );
  }

  const now = Date.now();

  if (proposal.startAt && now < new Date(proposal.startAt).getTime()) {
    throw new GovernanceError(
      "Voting has not started",
      409,
      "VOTING_NOT_STARTED"
    );
  }

  if (proposal.endAt && now >= new Date(proposal.endAt).getTime()) {
    throw new GovernanceError(
      "Voting period has ended",
      409,
      "VOTING_ENDED"
    );
  }

  if (memberStore) {
    if (typeof memberStore.canVote !== "function") {
      throw new GovernanceError(
        "Member store must implement canVote()",
        503,
        "MEMBER_STORE_UNAVAILABLE"
      );
    }

    const eligible = await memberStore.canVote({
      voterId,
      proposalId: proposalIdValue,
    });

    if (!eligible) {
      throw new GovernanceError(
        "User is not eligible to vote",
        403,
        "VOTING_NOT_ALLOWED"
      );
    }
  }

  const existingVote = await voteStore.findByProposalAndVoter({
    proposalId: proposalIdValue,
    voterId,
  });

  if (existingVote) {
    throw new GovernanceError(
      "A vote has already been recorded for this proposal",
      409,
      "DUPLICATE_VOTE"
    );
  }

  const vote = {
    id: crypto.randomUUID(),
    proposalId: proposalIdValue,
    voterId,
    choice,
    createdAt: new Date().toISOString(),
  };

  // Enforce a unique constraint on (proposalId, voterId) in the database.
  // The pre-check alone cannot prevent concurrent duplicate votes.
  const created = await voteStore.create(vote);

  return sanitizeVote(created || vote);
}

async function activateProposal(proposalId, actorId) {
  const store = requireProposalStore();
  const proposal = await getProposalById(proposalId);

  if (!["draft", "pending"].includes(proposal.status)) {
    throw new GovernanceError(
      "Only draft or pending proposals can be activated",
      409,
      "INVALID_PROPOSAL_STATE"
    );
  }

  if (typeof store.update !== "function") {
    throw new GovernanceError(
      "Proposal store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const updated = await store.update(proposal.id, {
    status: "active",
    activatedBy: actorId,
    activatedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new GovernanceError(
      "Proposal could not be activated",
      409,
      "UPDATE_FAILED"
    );
  }

  return sanitizeProposal(updated);
}

async function finalizeProposal(proposalId, actorId) {
  const store = requireProposalStore();
  const proposal = await getProposalById(proposalId);

  if (proposal.status !== "active") {
    throw new GovernanceError(
      "Only active proposals can be finalized",
      409,
      "INVALID_PROPOSAL_STATE"
    );
  }

  if (proposal.endAt && Date.now() < new Date(proposal.endAt).getTime()) {
    throw new GovernanceError(
      "Voting period has not ended",
      409,
      "VOTING_STILL_OPEN"
    );
  }

  if (typeof store.getResults !== "function") {
    throw new GovernanceError(
      "Proposal store must implement getResults()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  if (typeof store.update !== "function") {
    throw new GovernanceError(
      "Proposal store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  const results = await store.getResults(proposal.id);

  if (!results || typeof results !== "object") {
    throw new GovernanceError(
      "Unable to calculate proposal results",
      503,
      "RESULTS_UNAVAILABLE"
    );
  }

  const forCount = Number(results.for || 0);
  const againstCount = Number(results.against || 0);
  const abstainCount = Number(results.abstain || 0);

  if (
    ![forCount, againstCount, abstainCount].every(
      (value) => Number.isFinite(value) && value >= 0
    )
  ) {
    throw new GovernanceError(
      "Invalid proposal results",
      503,
      "INVALID_RESULTS"
    );
  }

  // This is a simple one-vote-one-count rule. Replace it with the
  // project's actual voting-power/quorum rules before production use.
  const passed = forCount > againstCount;

  const updated = await store.update(proposal.id, {
    status: passed ? "passed" : "rejected",
    results: {
      for: forCount,
      against: againstCount,
      abstain: abstainCount,
    },
    finalizedBy: actorId,
    finalizedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  if (!updated) {
    throw new GovernanceError(
      "Proposal could not be finalized",
      409,
      "FINALIZE_FAILED"
    );
  }

  return sanitizeProposal(updated);
}

async function executeProposal(proposalId, actorId) {
  const store = requireProposalStore();
  const proposal = await getProposalById(proposalId);

  if (proposal.status !== "passed") {
    throw new GovernanceError(
      "Only passed proposals can be executed",
      409,
      "PROPOSAL_NOT_PASSED"
    );
  }

  if (
    !governanceExecutor ||
    typeof governanceExecutor.execute !== "function"
  ) {
    throw new GovernanceError(
      "Governance executor is not configured",
      503,
      "EXECUTOR_UNAVAILABLE"
    );
  }

  if (typeof store.update !== "function") {
    throw new GovernanceError(
      "Proposal store does not implement update()",
      503,
      "STORE_METHOD_UNAVAILABLE"
    );
  }

  // Use a conditional/atomic database update in production to prevent
  // two administrators from executing the same proposal concurrently.
  const locked = await store.update(proposal.id, {
    status: "executing",
    executionStartedAt: new Date().toISOString(),
    executionStartedBy: actorId,
    updatedAt: new Date().toISOString(),
  });

  if (!locked) {
    throw new GovernanceError(
      "Unable to lock proposal for execution",
      409,
      "EXECUTION_CONFLICT"
    );
  }

  try {
    const result = await governanceExecutor.execute(
      sanitizeProposal(proposal)
    );

    const updated = await store.update(proposal.id, {
      status: "executed",
      executionResult: result || null,
      executedBy: actorId,
      executedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    if (!updated) {
      throw new GovernanceError(
        "Execution completed but proposal status could not be updated",
        503,
        "EXECUTION_RECONCILIATION_REQUIRED"
      );
    }

    return sanitizeProposal(updated);
  } catch (error) {
    // Do not blindly retry external blockchain actions: execution may
    // have succeeded even if the external response was lost.
    await store.update(proposal.id, {
      status: "passed",
      executionError: "Execution outcome requires reconciliation",
      updatedAt: new Date().toISOString(),
    });

    throw new GovernanceError(
      "Proposal execution outcome is uncertain; reconcile before retrying",
      502,
      "EXECUTION_OUTCOME_UNCERTAIN"
    );
  }
}

// GET /governance
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, offset } = parsePagination(req.query);
    const filters = { page, limit, offset };

    if (req.query.status) {
      if (!PROPOSAL_STATUSES.has(req.query.status)) {
        throw new GovernanceError("Invalid proposal status filter");
      }

      filters.status = req.query.status;
    }

    if (req.query.category) {
      filters.category = validateText(req.query.category, "category", 80);
    }

    const result = await listProposals(filters);

    res.json({
      success: true,
      data: result.items,
      pagination: {
        page,
        limit,
        total: result.total,
        totalPages: Math.ceil(result.total / limit),
      },
    });
  })
);

// GET /governance/:proposalId
router.get(
  "/:proposalId",
  asyncHandler(async (req, res) => {
    const proposal = await getProposalById(req.params.proposalId);

    res.json({
      success: true,
      data: proposal,
    });
  })
);

// POST /governance
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const creatorId = requireUser(req);
    const proposal = await createProposal(req.body, creatorId);

    await recordAudit("governance.proposal_created", req, {
      proposalId: proposal.id,
    });

    res.status(201).json({
      success: true,
      data: proposal,
    });
  })
);

// POST /governance/:proposalId/vote
router.post(
  "/:proposalId/vote",
  asyncHandler(async (req, res) => {
    const voterId = requireUser(req);
    const choice = req.body?.choice;

    const vote = await castVote(
      req.params.proposalId,
      voterId,
      choice
    );

    await recordAudit("governance.vote_cast", req, {
      proposalId: vote.proposalId,
      choice: vote.choice,
    });

    res.status(201).json({
      success: true,
      data: vote,
    });
  })
);

// POST /governance/:proposalId/activate
router.post(
  "/:proposalId/activate",
  asyncHandler(async (req, res) => {
    const actorId = requireUser(req);
    requireAdmin(req);

    const proposal = await activateProposal(
      req.params.proposalId,
      actorId
    );

    await recordAudit("governance.proposal_activated", req, {
      proposalId: proposal.id,
    });

    res.json({
      success: true,
      data: proposal,
    });
  })
);

// POST /governance/:proposalId/finalize
router.post(
  "/:proposalId/finalize",
  asyncHandler(async (req, res) => {
    const actorId = requireUser(req);
    requireAdmin(req);

    const proposal = await finalizeProposal(
      req.params.proposalId,
      actorId
    );

    await recordAudit("governance.proposal_finalized", req, {
      proposalId: proposal.id,
      status: proposal.status,
    });

    res.json({
      success: true,
      data: proposal,
    });
  })
);

// POST /governance/:proposalId/execute
router.post(
  "/:proposalId/execute",
  asyncHandler(async (req, res) => {
    const actorId = requireUser(req);
    requireAdmin(req);

    const proposal = await executeProposal(
      req.params.proposalId,
      actorId
    );

    await recordAudit("governance.proposal_executed", req, {
      proposalId: proposal.id,
      status: proposal.status,
    });

    res.json({
      success: true,
      data: proposal,
    });
  })
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (statusCode >= 500) {
    console.error("[governance] Request failed:", error);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code: error.code || "INTERNAL_SERVER_ERROR",
      message:
        statusCode >= 500 && statusCode !== 503
          ? "Internal server error"
          : error.message,
    },
  });
});



export const initialize = initialize;
export const createProposal = createProposal;
export const getProposalById = getProposalById;
export const listProposals = listProposals;
export const castVote = castVote;
export const activateProposal = activateProposal;
export const finalizeProposal = finalizeProposal;
export const executeProposal = executeProposal;
export const sanitizeProposal = sanitizeProposal;
export const GovernanceError = GovernanceError;

Object.assign(router, {
  initialize: initialize,
  createProposal: createProposal,
  getProposalById: getProposalById,
  listProposals: listProposals,
  castVote: castVote,
  activateProposal: activateProposal,
  finalizeProposal: finalizeProposal,
  executeProposal: executeProposal,
  sanitizeProposal: sanitizeProposal,
  GovernanceError: GovernanceError
});
export default router;
