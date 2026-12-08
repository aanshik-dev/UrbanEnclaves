const STATUS_LABELS = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  500: "INTERNAL_SERVER_ERROR",
};

export const sendSuccess = (res, data, statusCode = 200) => {
  return res.status(statusCode).json({
    timestamp: null,
    error: null,
    data,
  });
};

export const sendError = (res, statusCode = 500, message = "Internal Server Error", statusLabel = null) => {
  return res.status(statusCode).json({
    timestamp: new Date().toISOString(),
    error: {
      status: statusLabel || STATUS_LABELS[statusCode] || "INTERNAL_SERVER_ERROR",
      message,
    },
    data: null,
  });
};
