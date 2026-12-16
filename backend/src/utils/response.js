function sendSuccess(res, data, meta = {}, statusCode = 200) {
  const requestId = res.req && res.req.requestId ? res.req.requestId : undefined;
  const responseMeta = {
    ...(requestId ? { requestId } : {}),
    ...meta
  };
  return res.status(statusCode).json({
    success: true,
    data,
    meta: responseMeta
  });
}

function buildPaginationMeta(total, page, pageSize) {
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1;
  return {
    total,
    page,
    pageSize,
    totalPages
  };
}

module.exports = {
  sendSuccess,
  buildPaginationMeta
};
