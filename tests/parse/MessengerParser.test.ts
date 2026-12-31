import { MessengerParser } from "@pipeline/parse/parsers/MessengerParser";
import { tokenize } from "@pipeline/process/nlp/Tokenizer";

import { runParserFromString } from "@tests/parse/Parse";

describe("Messenger JSON Unicode decoding", () => {
    test("repairs UTF-8 bytes escaped as Latin-1 code points", async () => {
        const input = String.raw`{
            "title": "Caf\u00c3\u00a9",
            "participants": [{"name":"Jos\u00C3\u00A9"}],
            "thread_path": "inbox/chat",
            "messages": [
                {"sender_name":"Jos\u00C3\u00A9", "timestamp_ms":2,
                 "content":"don\u00e2\u0080\u0099t cry \u00f0\u009f\u0098\u00ad"},
                {"sender_name":"José", "timestamp_ms":1, "content":"\u00e3\u0081\u0082 \u00d8\u00b3"}
            ]
        }`;

        const parsed = await runParserFromString(MessengerParser, [input]);
        expect(parsed.channels[0].name).toBe("Café");
        expect(parsed.authors.map((a) => a.name)).toEqual(["José", "José"]);
        expect(parsed.messages.map((m) => m.authorId)).toEqual(["José", "José"]);
        expect(parsed.messages.map((m) => m.textContent)).toEqual(["あ س", "don’t cry 😭"]);
        expect(tokenize(parsed.messages[1].textContent!)).toContainEqual({ text: "😭", tag: "emoji" });
    });

    test("preserves ordinary JSON escapes, literal text, and malformed byte sequences", async () => {
        const input = String.raw`{
            "title":"Chat",
            "participants":[{"name":"Alice"}],
            "thread_path":"inbox/chat",
            "messages":[
                {"sender_name":"Alice", "timestamp_ms":4},
                {"sender_name":"Alice", "timestamp_ms":3,
                 "content":"\u00c0\u00af \u00ed\u00a0\u0080 \u00f4\u0090\u0080\u0080 \u00c3"},
                {"sender_name":"Alice", "timestamp_ms":2,
                 "content":"normal é Ã© \u00e9 \ud83d\ude00 \\u00c3\\u00a9 \"quoted\""},
                {"sender_name":"Alice", "timestamp_ms":1,
                 "content":"\u00ef\u00bb\u00bf\u00e2\u0082\u00ac"}
            ]
        }`;

        const parsed = await runParserFromString(MessengerParser, [input]);
        expect(parsed.messages.map((m) => m.textContent)).toEqual([
            "\uFEFF€",
            'normal é Ã© é 😀 \\u00c3\\u00a9 "quoted"',
            "\u00c0\u00af \u00ed\u00a0\u0080 \u00f4\u0090\u0080\u0080 \u00c3",
            undefined,
        ]);
    });
});
