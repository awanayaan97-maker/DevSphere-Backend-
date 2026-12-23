
const { convert } = require("html-to-text");

function htmlToText(html = "") {
    return convert(html, {
        wordwrap: false,
        selectors: [
            { selector: "script", format: "skip" },
            { selector: "style", format: "skip" },
            { selector: "img", format: "skip" },
            { selector: "a", options: { hideLinkHrefIfSameAsText: true } },
        ],
    }).trim();
}

module.exports = htmlToText;