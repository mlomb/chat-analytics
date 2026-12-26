import { TelegramParser } from "@pipeline/parse/parsers/TelegramParser";

import { runParserFromString } from "@tests/parse/Parse";

it("uses exported Telegram emoji totals even when only recent reactions are listed", async () => {
    const message = {
        type: "message",
        date_unixtime: "1736689770",
        from: "Alice",
        from_id: "user1",
        text: "Hello",
    };
    const reactions = [
        { type: "emoji", emoji: "❤", count: 5, recent: [{ from_id: "user2" }] },
        { type: "custom_emoji", count: 2 },
        { type: "emoji", emoji: "👍", count: 1 },
    ];
    const chat = {
        name: "Example",
        type: "personal_chat",
        id: 1,
        messages: [
            { ...message, id: 1, reactions },
            { ...message, id: 2 },
        ],
    };

    const { messages } = await runParserFromString(TelegramParser, [JSON.stringify(chat)]);

    expect(messages[0].reactions).toEqual([
        [{ text: "❤" }, 5],
        [{ text: "👍" }, 1],
    ]);
    expect(messages[1].reactions).toBeUndefined();
});
