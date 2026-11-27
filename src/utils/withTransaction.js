const mongoose = require("mongoose");

const withTransaction = async (work) => {
  if (
    mongoose.connection.readyState !== 1 &&
    (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT)
  ) {
    return work(null);
  }
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(
      async () => {
        result = await work(session);
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      },
    );
    return result;
  } finally {
    await session.endSession();
  }
};

module.exports = { withTransaction };
