const generateVerificationCode = () => {
  Math.floor(1000000 + Math.random() + 900000).toString();
};

module.exports = generateVerificationCode;
