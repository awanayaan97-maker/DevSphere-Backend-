
function errorMiddleware(err, req, res, next) {

    if (res.headersSent) {
        return next(err);
    }

    const message = err.message || "Internal Server Error"
    const statusCode = err.statusCode || 500

    res.status(statusCode).json({
        status: false,
        message: message
    })
}

module.exports = errorMiddleware