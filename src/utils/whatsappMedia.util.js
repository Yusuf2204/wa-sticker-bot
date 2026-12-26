const { MessageMedia } = require('whatsapp-web.js');
const logger = require('./logger.util');

/**
 * Resolve the target message containing media (current message or quoted message).
 */
async function resolveTargetMediaMessage(msg, logPrefix = 'MEDIA') {
  if (msg.hasMedia) {
    return msg;
  }
  if (msg.hasQuotedMsg) {
    try {
      return await msg.getQuotedMessage();
    } catch (err) {
      logger.warn(`[${logPrefix}] Failed to get quoted message: ${err.message}`);
    }
  }
  return null;
}

/**
 * Download media from a WhatsApp message with @c.us <-> @lid stanza fallback
 * for quoted messages when whatsapp-web.js returns null.
 */
async function downloadMessageMedia(targetMsg, msg, client, logPrefix = 'MEDIA') {
  let media = null;

  try {
    const msgId = targetMsg.id?._serialized || targetMsg.id?.$1;
    logger.info(`[${logPrefix}] Downloading media for msg id=${msgId}, type=${targetMsg.type}`);
    media = await targetMsg.downloadMedia();

    if ((!media || !media.data) && msg.hasQuotedMsg && targetMsg.id) {
      const stanzaId = targetMsg.id.id;
      const fromMe = targetMsg.id.fromMe ? 'true' : 'false';
      const altId = `${fromMe}_${msg.from}_${stanzaId}`;
      const currentId = targetMsg.id._serialized || targetMsg.id.$1;

      if (altId !== currentId && client && client.pupPage) {
        logger.info(`[${logPrefix}] Retrying download with alternate mapped ID: ${altId}`);
        const altResult = await client.pupPage.evaluate(async (mappedId) => {
          const resolved = await window.WWebJS.resolveMediaBlob(mappedId);
          if (!resolved) return null;
          const data = await window.WWebJS.arrayBufferToBase64Async(
            await resolved.blob.arrayBuffer()
          );
          return {
            data,
            mimetype: resolved.mimetype,
            filename: resolved.filename,
            filesize: resolved.filesize
          };
        }, altId);

        if (altResult && altResult.data) {
          media = new MessageMedia(
            altResult.mimetype,
            altResult.data,
            altResult.filename,
            altResult.filesize
          );
          logger.info(
            `[${logPrefix}] Alternate mapped download succeeded: mimetype=${media.mimetype}, size=${media.data.length}`
          );
        }
      }
    }
  } catch (err) {
    logger.error(`[${logPrefix}] Error downloadMedia: ${err.message}`);
  }

  return media;
}

module.exports = {
  resolveTargetMediaMessage,
  downloadMessageMedia
};
