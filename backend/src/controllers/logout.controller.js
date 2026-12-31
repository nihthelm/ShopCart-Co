const User = require("../models/User");
const isText = require("../utils/isText");

const logout = async (req, res) => {
  const cookies = req.cookies;
  if (!isText(cookies?.jwt)) return res.sendStatus(204);

  const refreshToken = cookies.jwt;

  const foundUser = await User.findOne({ refreshToken }).exec();
  if (foundUser) {
    foundUser.refreshToken = "";
    await foundUser.save();
  }

  res.clearCookie("jwt", {
    httpOnly: true,
    secure: true,
    sameSite: "None",
  });

  res.sendStatus(204);
};

module.exports = { logout };
