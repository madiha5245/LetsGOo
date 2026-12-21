const DEVELOPMENT_USER_ID = "00000000-0000-4000-8000-000000000001";

function setDevelopmentUser(req, _res, next) {
    req.user = { id: DEVELOPMENT_USER_ID };
    next();
}

module.exports = {
    DEVELOPMENT_USER_ID,
    setDevelopmentUser,
};
