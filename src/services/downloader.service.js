const instagram = require('./downloaders/instagram.service');
const twitter = require('./downloaders/twitter.service');
const tiktok = require('./downloaders/tiktok.service');
const facebook = require('./downloaders/facebook.service');

module.exports = {
  downloadInstagram: instagram.downloadInstagram,
  downloadTwitter: twitter.downloadTwitter,
  downloadTwitterVideo: twitter.downloadTwitter,
  downloadTikTok: tiktok.downloadTikTok,
  downloadFacebook: facebook.downloadFacebook
};