
const mongoose = require('mongoose');

async function executeTransaction(callback) {

    const session = await mongoose.startSession();

    try {

        return await session.withTransaction(async () => {
            return await callback(session);
        });

    } finally {
        await session.endSession();
    }
}

module.exports = executeTransaction;