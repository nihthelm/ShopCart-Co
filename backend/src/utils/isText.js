// JSON bodies and cookies can hold objects where a string is expected.
const isText = (value) => typeof value === "string" && value.length > 0;

module.exports = isText;
