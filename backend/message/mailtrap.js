const { MailtrapClient } = require("mailtrap");

const TOKEN = process.env.MAIL_TRAP;

const client = new MailtrapClient({
  token: TOKEN,
});

const sender = {
  email: "hello@demomailtrap.co",
  name: "Mailtrap Test",
};

const recipients = [
  {
    email: "opatorohope5@gmail.com",
  },
];

module.exports = { sender, client, recipients };
