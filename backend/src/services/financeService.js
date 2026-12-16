const crypto = require('node:crypto');
const { query, withTransaction } = require('../db/pool');
const { buildScopeConditions, assertProposalScope } = require('../middleware/auth');
const { logAuditEvent } = require('./auditService');
const AppError = require('../utils/AppError');
const { parseMoneyToPaise, paiseToDecimalString, normalizeMoneyString } = require('../utils/money');
const { isValidIsoDate } = require('../utils/dates');
const { assertUuid, requireString, optionalString, requireEnum } = require('../utils/validation');

const LEGAL_LABEL = 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION';

function formatAssessment(r) {
  return {
    id: r.id,
    assessmentCode: r.assessment_code,
    proposalId: r.proposal_id,
    proposalCode: r.proposal_code,
    parcelId: r.parcel_id,
    parcelCode: r.parcel_code,
    versionNo: r.version_no,
    isCurrent: r.is_current,
    status: r.status,
    currency: r.currency,
    components: r.components || [],
    totalAmountInr: r.total_amount_inr,
    legalLabel: r.legal_label,
    explanatoryNotes: r.explanatory_notes,
    returnReason: r.return_reason,
    supportingDocId: r.supporting_doc_id,
    preparedBy: r.prepared_by,
    verifiedBy: r.verified_by,
    verifiedAt: r.verified_at,
    approvedBy: r.approved_by,
    approvedAt: r.approved_at,
    paidTotalInr: r.paid_total_inr !== undefined ? r.paid_total_inr : undefined,
    isDemo: r.is_demo,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function formatPayment(r) {
  return {
    id: r.id,
    paymentRef: r.payment_ref,
    assessmentId: r.assessment_id,
    assessmentCode: r.assessment_code,
    parcelId: r.parcel_id,
    parcelCode: r.parcel_code,
    proposalId: r.proposal_id,
    proposalCode: r.proposal_code,
    payeeName: r.payee_name,
    payeeOwnerId: r.payee_owner_id,
    amountInr: r.amount_inr,
    currency: r.currency,
    paymentMode: r.payment_mode,
    utrReference: r.utr_reference,
    status: r.status,
    paymentDate: r.payment_date,
    retryOfPaymentId: r.retry_of_payment_id,
    failureReason: r.failure_reason,
    evidenceDocumentId: r.evidence_document_id,
    initiatedBy: r.initiated_by,
    approvedBy: r.approved_by,
    approvedAt: r.approved_at,
    notes: r.notes,
    isDemo: r.is_demo,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function validateComponentsAndTotal(components) {
  if (!Array.isArray(components) || components.length === 0) {
    throw new AppError('At least one manually assessed component is required', 400, 'VALIDATION_ERROR');
  }
  let totalPaise = 0n;
  const normalized = [];
  for (const c of components) {
    const label = requireString(c, 'label', { min: 2, max: 180, label: 'Component label' });
    let amountStr;
    try {
      const p = parseMoneyToPaise(c.amountInr, { allowNegative: false, allowZero: true, fieldName: 'component.amountInr' });
      totalPaise += p;
      amountStr = paiseToDecimalString(p);
    } catch (err) {
      throw new AppError(err.message, 400, 'VALIDATION_ERROR');
    }
    normalized.push({
      label,
      amountInr: amountStr,
      note: optionalString(c, 'note', { max: 300 }) || 'Manually entered illustrative amount'
    });
  }
  return { components: normalized, totalAmountInr: paiseToDecimalString(totalPaise) };
}

async function listAssessments(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('ca.is_test_fixture = FALSE', 'p.is_test_fixture = FALSE');
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`ca.proposal_id = $${params.length}`);
  }
  if (queryParams.parcelId) {
    params.push(assertUuid(queryParams.parcelId, 'parcelId'));
    conds.push(`ca.parcel_id = $${params.length}`);
  }
  if (queryParams.includeHistory !== 'true') {
    conds.push('ca.is_current = TRUE');
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT ca.*, p.proposal_code, lp.parcel_code,
            COALESCE((
              SELECT SUM(cp.amount_inr)::text
              FROM compensation_payments cp
              WHERE cp.assessment_id = ca.id AND cp.status <> 'FAILED'
            ), '0.00') AS paid_total_inr
     FROM compensation_assessments ca
     JOIN acquisition_proposals p ON p.id = ca.proposal_id
     JOIN land_parcels lp ON lp.id = ca.parcel_id
     ${where}
     ORDER BY lp.parcel_code ASC, ca.version_no DESC`,
    params
  );
  return res.rows.map(formatAssessment);
}

async function createOrSupersedeAssessment(user, body, requestId) {
  const parcelId = assertUuid(body.parcelId, 'parcelId');
  const explanatoryNotes = optionalString(body, 'explanatoryNotes', { max: 2000 });
  const supportingDocId = body.supportingDocId ? assertUuid(body.supportingDocId, 'supportingDocId') : null;
  const { components, totalAmountInr } = validateComponentsAndTotal(body.components);

  return withTransaction(async (client) => {
    const parcelRes = await client.query(
      `SELECT lp.*, p.proposing_agency
       FROM land_parcels lp
       JOIN acquisition_proposals p ON p.id = lp.proposal_id
       WHERE lp.id = $1 FOR UPDATE`,
      [parcelId]
    );
    if (parcelRes.rows.length === 0) throw new AppError('Parcel not found', 404, 'PARCEL_NOT_FOUND');
    const parcel = parcelRes.rows[0];
    assertProposalScope(user, parcel);

    const prevRes = await client.query(
      'SELECT * FROM compensation_assessments WHERE parcel_id = $1 AND is_current = TRUE FOR UPDATE',
      [parcelId]
    );
    let versionNo = 1;
    let assessmentCode = `COMP-${parcel.parcel_code}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    if (prevRes.rows.length > 0) {
      const prev = prevRes.rows[0];
      const maxRes = await client.query(
        'SELECT COALESCE(MAX(version_no), 0)::int AS max_ver FROM compensation_assessments WHERE parcel_id = $1',
        [parcelId]
      );
      versionNo = maxRes.rows[0].max_ver + 1;
      assessmentCode = prev.assessment_code;
      await client.query(
        `UPDATE compensation_assessments
         SET is_current = FALSE,
             status = CASE WHEN status = 'DISPUTED' THEN 'DISPUTED' ELSE 'SUPERSEDED' END
         WHERE id = $1`,
        [prev.id]
      );
    }

    const ins = await client.query(
      `INSERT INTO compensation_assessments (
         assessment_code, proposal_id, parcel_id, version_no, is_current, status,
         currency, components, total_amount_inr, legal_label, explanatory_notes,
         supporting_doc_id, prepared_by, is_demo
       )
       VALUES ($1,$2,$3,$4,TRUE,'DRAFT','INR',$5,$6,$7,$8,$9,$10,FALSE)
       RETURNING *`,
      [
        assessmentCode,
        parcel.proposal_id,
        parcelId,
        versionNo,
        JSON.stringify(components),
        totalAmountInr,
        LEGAL_LABEL,
        explanatoryNotes,
        supportingDocId,
        user.id
      ]
    );

    const created = ins.rows[0];
    await logAuditEvent(client, {
      actor: user,
      action: versionNo > 1 ? 'ASSESSMENT_VERSION_SUPERSEDED' : 'ASSESSMENT_CREATED',
      entityType: 'COMPENSATION_ASSESSMENT',
      entityId: created.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: {
        assessmentCode,
        parcelCode: parcel.parcel_code,
        versionNo,
        totalAmountInr,
        legalLabel: LEGAL_LABEL
      }
    });
    return formatAssessment({ ...created, parcel_code: parcel.parcel_code });
  });
}

async function verifyAssessment(user, assessmentId, body, requestId) {
  const decision = requireEnum(body.decision || 'VERIFY', ['VERIFY', 'RETURN'], 'decision');
  const reason = optionalString(body, 'reason', { max: 1000 });
  if (decision === 'RETURN' && (!reason || reason.length < 5)) {
    throw new AppError('A return reason (minimum 5 characters) is required', 400, 'REASON_REQUIRED');
  }

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT ca.*, p.state_code, p.district_name, p.proposing_agency, lp.parcel_code
       FROM compensation_assessments ca
       JOIN acquisition_proposals p ON p.id = ca.proposal_id
       JOIN land_parcels lp ON lp.id = ca.parcel_id
       WHERE ca.id = $1 FOR UPDATE`,
      [assessmentId]
    );
    if (res.rows.length === 0) throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    const current = res.rows[0];
    assertProposalScope(user, current);

    if (!current.is_current || current.status !== 'DRAFT') {
      throw new AppError(
        `Cannot finance-verify assessment in status ${current.status}. Only current DRAFT assessments can be verified.`,
        409,
        'INVALID_ASSESSMENT_STATE'
      );
    }
    if (current.prepared_by && current.prepared_by === user.id) {
      throw new AppError('Maker-checker violation: preparer cannot finance-verify their own assessment', 403, 'SELF_VERIFICATION_DENIED');
    }

    const nextStatus = decision === 'VERIFY' ? 'FINANCE_VERIFIED' : 'RETURNED';
    const upd = await client.query(
      `UPDATE compensation_assessments
       SET status = $1, verified_by = $2, verified_at = NOW(), return_reason = $3
       WHERE id = $4
       RETURNING *`,
      [nextStatus, user.id, decision === 'RETURN' ? reason : null, assessmentId]
    );

    await logAuditEvent(client, {
      actor: user,
      action: decision === 'VERIFY' ? 'ASSESSMENT_FINANCE_VERIFIED' : 'ASSESSMENT_RETURNED',
      entityType: 'COMPENSATION_ASSESSMENT',
      entityId: assessmentId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { status: current.status },
      afterSnapshot: { status: nextStatus, reason }
    });
    return formatAssessment({ ...upd.rows[0], parcel_code: current.parcel_code });
  });
}

async function approveAssessment(user, assessmentId, body, requestId) {
  const decision = requireEnum(body.decision || 'APPROVE', ['APPROVE', 'RETURN', 'DISPUTE'], 'decision');
  const reason = optionalString(body, 'reason', { max: 1000 });
  if (decision !== 'APPROVE' && (!reason || reason.length < 5)) {
    throw new AppError('A reason (minimum 5 characters) is required', 400, 'REASON_REQUIRED');
  }

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT ca.*, p.state_code, p.district_name, p.proposing_agency, lp.parcel_code
       FROM compensation_assessments ca
       JOIN acquisition_proposals p ON p.id = ca.proposal_id
       JOIN land_parcels lp ON lp.id = ca.parcel_id
       WHERE ca.id = $1 FOR UPDATE`,
      [assessmentId]
    );
    if (res.rows.length === 0) throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    const current = res.rows[0];
    assertProposalScope(user, current);

    if (!current.is_current) {
      throw new AppError('Only the current assessment version can be decided', 409, 'INVALID_ASSESSMENT_STATE');
    }
    if (decision === 'APPROVE' && current.status !== 'FINANCE_VERIFIED') {
      throw new AppError(
        `Assessment must be FINANCE_VERIFIED before approval (current status: ${current.status})`,
        409,
        'INVALID_ASSESSMENT_STATE'
      );
    }
    if (decision === 'RETURN' && !['FINANCE_VERIFIED', 'DRAFT'].includes(current.status)) {
      throw new AppError(`Cannot return assessment in status ${current.status}`, 409, 'INVALID_ASSESSMENT_STATE');
    }
    if (current.prepared_by && current.prepared_by === user.id) {
      throw new AppError('Maker-checker violation: preparer cannot approve their own assessment', 403, 'SELF_APPROVAL_DENIED');
    }
    if (current.verified_by && current.verified_by === user.id) {
      throw new AppError('Separation-of-duties violation: finance verifier cannot approve the same assessment', 403, 'SELF_APPROVAL_DENIED');
    }

    const nextStatus =
      decision === 'APPROVE' ? 'APPROVED' : decision === 'DISPUTE' ? 'DISPUTED' : 'RETURNED';
    const upd = await client.query(
      `UPDATE compensation_assessments
       SET status = $1, approved_by = $2, approved_at = NOW(), return_reason = $3
       WHERE id = $4
       RETURNING *`,
      [nextStatus, user.id, decision === 'APPROVE' ? null : reason, assessmentId]
    );

    await logAuditEvent(client, {
      actor: user,
      action: `ASSESSMENT_${nextStatus}`,
      entityType: 'COMPENSATION_ASSESSMENT',
      entityId: assessmentId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { status: current.status },
      afterSnapshot: { status: nextStatus, reason, totalAmountInr: current.total_amount_inr }
    });
    return formatAssessment({ ...upd.rows[0], parcel_code: current.parcel_code });
  });
}

async function listPayments(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('cp.is_test_fixture = FALSE', 'p.is_test_fixture = FALSE');
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`cp.proposal_id = $${params.length}`);
  }
  if (queryParams.assessmentId) {
    params.push(assertUuid(queryParams.assessmentId, 'assessmentId'));
    conds.push(`cp.assessment_id = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT cp.*, ca.assessment_code, lp.parcel_code, p.proposal_code
     FROM compensation_payments cp
     JOIN compensation_assessments ca ON ca.id = cp.assessment_id
     JOIN land_parcels lp ON lp.id = cp.parcel_id
     JOIN acquisition_proposals p ON p.id = cp.proposal_id
     ${where}
     ORDER BY cp.created_at DESC`,
    params
  );
  return res.rows.map(formatPayment);
}

async function createPayment(user, body, requestId) {
  const assessmentId = assertUuid(body.assessmentId, 'assessmentId');
  const payeeName = requireString(body, 'payeeName', { min: 2, max: 180, label: 'Payee Name' });
  const paymentMode = optionalString(body, 'paymentMode', { max: 40 }) || 'PFMS_DBT_MOCK';
  const utrReference = optionalString(body, 'utrReference', { max: 80 });
  const retryOfPaymentId = body.retryOfPaymentId ? assertUuid(body.retryOfPaymentId, 'retryOfPaymentId') : null;
  const evidenceDocumentId = body.evidenceDocumentId ? assertUuid(body.evidenceDocumentId, 'evidenceDocumentId') : null;
  const notes = optionalString(body, 'notes', { max: 1000 });
  const paymentDate = optionalString(body, 'paymentDate', { max: 20 });
  if (paymentDate && !isValidIsoDate(paymentDate)) {
    throw new AppError('paymentDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  }

  let amountInr;
  let amountPaise;
  try {
    amountPaise = parseMoneyToPaise(body.amountInr, { allowNegative: false, allowZero: false, fieldName: 'amountInr' });
    amountInr = paiseToDecimalString(amountPaise);
  } catch (err) {
    throw new AppError(err.message, 400, 'VALIDATION_ERROR');
  }

  return withTransaction(async (client) => {
    const aRes = await client.query(
      `SELECT ca.*, p.state_code, p.district_name, p.proposing_agency, lp.parcel_code
       FROM compensation_assessments ca
       JOIN acquisition_proposals p ON p.id = ca.proposal_id
       JOIN land_parcels lp ON lp.id = ca.parcel_id
       WHERE ca.id = $1 FOR UPDATE`,
      [assessmentId]
    );
    if (aRes.rows.length === 0) throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    const assessment = aRes.rows[0];
    assertProposalScope(user, assessment);

    if (assessment.status !== 'APPROVED') {
      throw new AppError(
        `Payments can only be initiated against APPROVED assessments (current: ${assessment.status})`,
        409,
        'ASSESSMENT_NOT_APPROVED'
      );
    }

    if (retryOfPaymentId) {
      const oldPay = await client.query(
        'SELECT status, assessment_id FROM compensation_payments WHERE id = $1',
        [retryOfPaymentId]
      );
      if (oldPay.rows.length === 0 || oldPay.rows[0].assessment_id !== assessmentId || oldPay.rows[0].status !== 'FAILED') {
        throw new AppError('Retry reference must point to a FAILED payment for the same assessment', 400, 'INVALID_RETRY_REF');
      }
    }

    // Aggregate cap enforcement using exact BigInt paise (FAILED payments excluded from committed sum)
    const sumRes = await client.query(
      `SELECT COALESCE(SUM(amount_inr), 0)::text AS committed
       FROM compensation_payments
       WHERE assessment_id = $1 AND status <> 'FAILED'`,
      [assessmentId]
    );
    const committedPaise = parseMoneyToPaise(sumRes.rows[0].committed, { allowNegative: false, allowZero: true });
    const capPaise = parseMoneyToPaise(assessment.total_amount_inr, { allowNegative: false, allowZero: true });
    if (committedPaise + amountPaise > capPaise) {
      const remaining = paiseToDecimalString(capPaise - committedPaise);
      throw new AppError(
        `Payment exceeds approved assessment cap. Remaining payable amount: INR ${remaining}`,
        409,
        'PAYMENT_CAP_EXCEEDED'
      );
    }

    const paymentRef = `PAY-${assessment.parcel_code}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const ins = await client.query(
      `INSERT INTO compensation_payments (
         payment_ref, assessment_id, parcel_id, proposal_id, payee_name,
         amount_inr, currency, payment_mode, utr_reference, status,
         payment_date, retry_of_payment_id, evidence_document_id, initiated_by, notes, is_demo
       )
       VALUES ($1,$2,$3,$4,$5,$6,'INR',$7,$8,'PENDING',$9,$10,$11,$12,$13,FALSE)
       RETURNING *`,
      [
        paymentRef, assessmentId, assessment.parcel_id, assessment.proposal_id, payeeName,
        amountInr, paymentMode, utrReference, paymentDate, retryOfPaymentId, evidenceDocumentId, user.id, notes
      ]
    );
    const created = ins.rows[0];
    await logAuditEvent(client, {
      actor: user,
      action: 'PAYMENT_INITIATED',
      entityType: 'COMPENSATION_PAYMENT',
      entityId: created.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { paymentRef, assessmentId, amountInr, status: 'PENDING', retryOfPaymentId }
    });
    return formatPayment({ ...created, assessment_code: assessment.assessment_code, parcel_code: assessment.parcel_code });
  });
}

async function approvePayment(user, paymentId, requestId) {
  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT cp.*, p.state_code, p.district_name, p.proposing_agency
       FROM compensation_payments cp
       JOIN acquisition_proposals p ON p.id = cp.proposal_id
       WHERE cp.id = $1 FOR UPDATE`,
      [paymentId]
    );
    if (res.rows.length === 0) throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
    const current = res.rows[0];
    assertProposalScope(user, current);

    if (current.status !== 'PENDING') {
      throw new AppError(`Only PENDING payments can be approved (current: ${current.status})`, 409, 'INVALID_PAYMENT_STATE');
    }
    if (current.initiated_by && current.initiated_by === user.id) {
      throw new AppError('Maker-checker violation: initiator cannot approve their own payment', 403, 'SELF_APPROVAL_DENIED');
    }

    const upd = await client.query(
      `UPDATE compensation_payments
       SET status = 'APPROVED_FOR_PAYMENT', approved_by = $1, approved_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [user.id, paymentId]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'PAYMENT_APPROVED',
      entityType: 'COMPENSATION_PAYMENT',
      entityId: paymentId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { status: current.status },
      afterSnapshot: { status: 'APPROVED_FOR_PAYMENT', amountInr: current.amount_inr }
    });
    return formatPayment(upd.rows[0]);
  });
}

async function updatePaymentDisbursement(user, paymentId, body, requestId) {
  const nextStatus = requireEnum(
    body.status,
    ['DISBURSED', 'DEPOSITED_IN_AUTHORITY', 'FAILED'],
    'status'
  );
  const utrReference = optionalString(body, 'utrReference', { max: 80 });
  const failureReason = optionalString(body, 'failureReason', { max: 1000 });
  const paymentDate = optionalString(body, 'paymentDate', { max: 20 });

  if (paymentDate && !isValidIsoDate(paymentDate)) {
    throw new AppError('paymentDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  }
  if (nextStatus === 'FAILED' && (!failureReason || failureReason.length < 5)) {
    throw new AppError('failureReason (minimum 5 characters) is required when marking a payment FAILED', 400, 'REASON_REQUIRED');
  }

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT cp.*, p.state_code, p.district_name, p.proposing_agency
       FROM compensation_payments cp
       JOIN acquisition_proposals p ON p.id = cp.proposal_id
       WHERE cp.id = $1 FOR UPDATE`,
      [paymentId]
    );
    if (res.rows.length === 0) throw new AppError('Payment not found', 404, 'PAYMENT_NOT_FOUND');
    const current = res.rows[0];
    assertProposalScope(user, current);

    if (current.status !== 'APPROVED_FOR_PAYMENT') {
      throw new AppError(
        `Payment must be APPROVED_FOR_PAYMENT before updating disbursement status (current: ${current.status})`,
        409,
        'INVALID_PAYMENT_STATE'
      );
    }

    const upd = await client.query(
      `UPDATE compensation_payments
       SET status = $1,
           utr_reference = COALESCE($2, utr_reference),
           payment_date = COALESCE($3, payment_date),
           failure_reason = $4
       WHERE id = $5
       RETURNING *`,
      [nextStatus, utrReference, paymentDate, nextStatus === 'FAILED' ? failureReason : null, paymentId]
    );
    await logAuditEvent(client, {
      actor: user,
      action: `PAYMENT_${nextStatus}`,
      entityType: 'COMPENSATION_PAYMENT',
      entityId: paymentId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { status: current.status },
      afterSnapshot: { status: nextStatus, utrReference, failureReason }
    });
    return formatPayment(upd.rows[0]);
  });
}

module.exports = {
  LEGAL_LABEL,
  normalizeMoneyString,
  listAssessments,
  createOrSupersedeAssessment,
  verifyAssessment,
  approveAssessment,
  listPayments,
  createPayment,
  approvePayment,
  updatePaymentDisbursement
};
