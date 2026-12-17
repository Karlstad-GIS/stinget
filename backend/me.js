const me = async (req, res) => {
  res.json({
    username: req.user.username,
    fullName: req.user.fullName,
    groups: req.user.groups
  });
};

module.exports = me;