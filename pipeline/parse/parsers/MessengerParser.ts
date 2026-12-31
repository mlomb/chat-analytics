import { AttachmentType } from "@pipeline/Attachments";
import { FileInput } from "@pipeline/parse/File";
import { Parser } from "@pipeline/parse/Parser";

// Some Messenger exports represent each byte of a UTF-8 sequence as a \u00xx escape.
// Only repair complete, valid UTF-8 sequences; ordinary JSON escapes and already
// decoded Unicode must not be reinterpreted as bytes.
const decodeMessengerJson = (text: string): string => {
    const continuation = /\\u00[89aAbB][\da-fA-F]/.source;
    const escapedBytes = new RegExp(
        [
            /\\\\/.source,
            /\\u00[cCdD][\da-fA-F]/.source + continuation,
            /\\u00[eE][\da-fA-F]/.source + "(?:" + continuation + "){2}",
            /\\u00[fF][0-4]/.source + "(?:" + continuation + "){3}",
        ].join("|"),
        "g"
    );
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

    return text.replace(escapedBytes, (match) => {
        // Skip escaped backslashes, so literal "\u00xx" text stays literal.
        if (match === "\\\\") return match;
        const bytes = new Uint8Array(
            Array.from(match.matchAll(/\\u00([\da-fA-F]{2})/g), (part) => parseInt(part[1], 16))
        );
        try {
            return decoder.decode(bytes);
        } catch {
            // Preserve invalid sequences rather than introducing U+FFFD.
            return match;
        }
    });
};

export class MessengerParser extends Parser {
    private messageIndex = 0;

    // Note: we might want to support the ZIP files provided by Facebook
    // there are two problems with this:
    // 1. there are many channels and users, combining them together would be a mess
    // 2. the ZIP files are very big, including lots of media files so loading the whole ZIP into memory is not feasible
    //
    // so, we just assume the user will provide the appropriate "message_<number>.json" files
    async *parse(file: FileInput) {
        const fileBuffer = await file.slice();
        const textContent = new TextDecoder("utf-8").decode(fileBuffer);

        // fortunately, there are only 10k messages per file,
        // so we can just parse the whole file at once :)
        const fileContent = JSON.parse(decodeMessengerJson(textContent)) as MessengerExportFile;

        this.emit("guild", {
            id: 0,
            name: "Messenger Chats",
        });
        this.emit("channel", {
            guildId: 0,
            id: fileContent.thread_path,
            name: fileContent.title,
            type: fileContent.participants.length > 2 ? "group" : "dm",
        });

        // we iterate the messages in reverse order since we want to iterate from older to newer
        for (const message of fileContent.messages.reverse()) {
            this.emit("author", {
                id: message.sender_name,
                name: message.sender_name,
                // are there bots in Messenger?
                bot: false,
            });

            this.emit("message", {
                id: this.messageIndex++,
                timestamp: message.timestamp_ms,
                authorId: message.sender_name,
                channelId: fileContent.thread_path,
                textContent: message.content,
                attachments: this.parseAttachments(message),
            });

            yield;
        }
    }

    parseAttachments(message: MessengerMessage): AttachmentType[] {
        const attachments: AttachmentType[] = [];
        if (message.photos) {
            for (const photo of message.photos) {
                attachments.push(AttachmentType.Image);
            }
        }
        if (message.audio_files) {
            for (const audio of message.audio_files) {
                attachments.push(AttachmentType.Audio);
            }
        }
        if (message.files) {
            for (const file of message.files) {
                attachments.push(AttachmentType.Other);
            }
        }
        if (message.sticker) {
            attachments.push(AttachmentType.Sticker);
        }
        return attachments;
    }
}
