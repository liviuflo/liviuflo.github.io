(function () {
    var LAYOUT = {
        marginX: 35,
        marginY: 40,
        lineHeightRatio: 1.4,
        paragraphTailRatio: 0.35,

        // Font sizes (pt)
        sizeH1: 18,
        sizeEmail: 11,
        sizeH2: 13,
        sizeH4: 11,
        sizeBody: 10.5,
        sizeNote: 9,

        // Vertical spacing (pt)
        gapAfterH1: 3,
        gapAfterEmail: 4,
        gapBeforeSection: 10,
        gapAfterSectionRule: 10,
        gapBeforeSubsection: 7,
        gapAfterSubsection: 1,
        gapAfterSubsectionText: 2,
        gapAfterListItem: 1,
        gapBeforeNote: 12,

        // Horizontal indents (pt)
        indentSubsectionList: 12,
        indentNestedList: 14,

        // Rule styling
        ruleOffsetY: 5,
        ruleWidth: 0.7,
        ruleColor: 190
    };

    var INK = [28, 28, 28];
    var MUTED = [90, 90, 90];
    var LINK = [36, 73, 107];

    function normalize(text) {
        return text.replace(/[ \t\r\n]+/g, " ");
    }

    function trimRuns(runs) {
        var copy = runs.map(function (run) { return Object.assign({}, run); });
        while (copy.length && copy[0].text && /^\s+$/.test(copy[0].text)) copy.shift();
        if (copy[0] && copy[0].text) copy[0].text = copy[0].text.replace(/^\s+/, "");
        while (copy.length && copy[copy.length - 1].text && /^\s+$/.test(copy[copy.length - 1].text)) copy.pop();
        if (copy.length && copy[copy.length - 1].text) {
            copy[copy.length - 1].text = copy[copy.length - 1].text.replace(/\s+$/, "");
        }
        return copy.filter(function (run) { return run.break || (run.text && run.text.length); });
    }

    function runsFrom(el, style) {
        var runs = [];
        function walk(node, current) {
            if (node.nodeType === Node.TEXT_NODE) {
                var text = normalize(node.textContent);
                if (text) runs.push(Object.assign({ text: text }, current));
                return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE || node.tagName === "UL") return;
            if (node.tagName === "BR") {
                runs.push({ break: true });
                return;
            }
            var next = Object.assign({}, current);
            if (node.tagName === "YEAR") {
                next.fontStyle = "italic";
                next.color = MUTED;
            } else if (node.tagName === "EM" || node.tagName === "I") {
                var bold = (current.fontStyle || "").indexOf("bold") !== -1;
                next.fontStyle = bold ? "bolditalic" : "italic";
            } else if (node.tagName === "A") {
                var rawHref = (node.getAttribute("href") || "").trim();
                if (rawHref) {
                    if (!/^(https?:|mailto:|tel:)/i.test(rawHref) && rawHref.indexOf("@") !== -1) {
                        rawHref = "mailto:" + rawHref;
                    } else if (!/^(https?:|mailto:|tel:|\/|#)/i.test(rawHref)) {
                        rawHref = "https://" + rawHref;
                    }
                    next.link = rawHref;
                    next.color = LINK;
                }
            }
            Array.prototype.forEach.call(node.childNodes, function (child) { walk(child, next); });
        }
        walk(el, style || { fontStyle: "normal" });
        return trimRuns(runs);
    }

    function tokensFrom(runs) {
        var tokens = [];
        runs.forEach(function (run) {
            if (run.break) {
                tokens.push({ break: true });
                return;
            }
            run.text.split(/(\s+)/).forEach(function (part) {
                if (part) tokens.push({ text: part, style: run });
            });
        });
        return tokens;
    }

    function buildCvPdf() {
        if (!window.jspdf || !window.jspdf.jsPDF) {
            throw new Error("jsPDF failed to load");
        }
        var root = document.getElementById("main");
        if (!root || !root.querySelector("cv-header")) {
            throw new Error("CV content is not loaded");
        }

        var doc = new window.jspdf.jsPDF({ unit: "pt", format: "a4" });
        var pageW = doc.internal.pageSize.getWidth();
        var pageH = doc.internal.pageSize.getHeight();
        var y = LAYOUT.marginY;

        function applyFont(style, size) {
            doc.setFont("helvetica", style.fontStyle || "normal");
            doc.setFontSize(size);
            var color = style.color || INK;
            doc.setTextColor(color[0], color[1], color[2]);
        }

        function widthOf(text, style, size) {
            applyFont(style, size);
            return doc.getTextWidth(text);
        }

        function newPage() {
            doc.addPage();
            y = LAYOUT.marginY;
        }

        function write(runs, opts) {
            var size = opts.size;
            var lineH = Math.round(size * LAYOUT.lineHeightRatio);
            var left = LAYOUT.marginX + (opts.indent || 0);
            var right = pageW - LAYOUT.marginX;
            if (!runs.length) return;

            if (opts.gapBefore && y > LAYOUT.marginY + 1) y += opts.gapBefore;
            if (y + (opts.keepWithNext ? lineH * 3 : lineH) > pageH - LAYOUT.marginY) newPage();

            var x = left;
            var baseline = y + size;

            function breakLine() {
                baseline += lineH;
                if (baseline > pageH - LAYOUT.marginY) {
                    doc.addPage();
                    y = LAYOUT.marginY;
                    baseline = y + size;
                }
                x = left;
            }

            function paint(text, style) {
                if (!text) return;
                applyFont(style, size);
                doc.text(text, x, baseline);
                var w = doc.getTextWidth(text);
                if (style.link) {
                    doc.setDrawColor(LINK[0], LINK[1], LINK[2]);
                    doc.setLineWidth(0.4);
                    doc.line(x, baseline + 1.6, x + w, baseline + 1.6);
                    doc.link(x, baseline - size * 0.85, w, size * 1.15, { url: style.link });
                }
                x += w;
            }

            tokensFrom(runs).forEach(function (token) {
                if (token.break) {
                    breakLine();
                    return;
                }
                var space = /^\s+$/.test(token.text);
                if (space && x === left) return;
                var text = token.text;
                var w = widthOf(text, token.style, size);
                if (x > left && x + w > right) {
                    breakLine();
                    if (space) return;
                    w = widthOf(text, token.style, size);
                }
                while (!space && w > right - left && text.length > 1) {
                    var fit = text.length;
                    while (fit > 1 && widthOf(text.slice(0, fit), token.style, size) > right - x) fit -= 1;
                    paint(text.slice(0, fit), token.style);
                    text = text.slice(fit);
                    breakLine();
                    w = widthOf(text, token.style, size);
                }
                paint(text, token.style);
            });

            y = baseline + Math.round(lineH * LAYOUT.paragraphTailRatio);
            if (opts.rule) {
                doc.setDrawColor(LAYOUT.ruleColor);
                doc.setLineWidth(LAYOUT.ruleWidth);
                doc.line(LAYOUT.marginX, baseline + LAYOUT.ruleOffsetY, right, baseline + LAYOUT.ruleOffsetY);
                y = baseline + LAYOUT.gapAfterSectionRule;
            }
            if (opts.gapAfter) y += opts.gapAfter;
        }

        function writeText(text, opts) {
            write([{ text: text, fontStyle: opts.fontStyle || "normal", color: opts.color }], opts);
        }

        function renderList(ul, indent) {
            Array.prototype.forEach.call(ul.children, function (li) {
                if (li.tagName !== "LI") return;
                var nested = Array.prototype.filter.call(li.children, function (child) {
                    return child.tagName === "UL";
                });
                var clone = li.cloneNode(true);
                Array.prototype.forEach.call(clone.querySelectorAll("ul"), function (list) {
                    list.remove();
                });
                write(
                    [{ text: "- ", fontStyle: "normal" }].concat(runsFrom(clone, { fontStyle: "normal" })),
                    { size: LAYOUT.sizeBody, indent: indent, gapAfter: LAYOUT.gapAfterListItem }
                );
                nested.forEach(function (list) { renderList(list, indent + LAYOUT.indentNestedList); });
            });
        }

        function renderSubsection(el) {
            var h4 = el.querySelector(":scope > h4");
            if (h4) {
                write(runsFrom(h4, { fontStyle: "bold" }), {
                    size: LAYOUT.sizeH4,
                    gapBefore: LAYOUT.gapBeforeSubsection,
                    gapAfter: LAYOUT.gapAfterSubsection,
                    keepWithNext: true
                });
            }
            Array.prototype.forEach.call(el.childNodes, function (node) {
                if (node.nodeType === Node.TEXT_NODE) {
                    var text = node.textContent.replace(/\s+/g, " ").trim();
                    if (text) writeText(text, { size: LAYOUT.sizeBody, gapAfter: LAYOUT.gapAfterSubsectionText });
                } else if (node.tagName === "UL") {
                    renderList(node, LAYOUT.indentSubsectionList);
                }
            });
        }

        Array.prototype.forEach.call(root.childNodes, function (node) {
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            if (node.tagName === "CV-HEADER") {
                var h1 = node.querySelector("h1");
                write(runsFrom(h1, { fontStyle: "bold" }), { size: LAYOUT.sizeH1, gapAfter: LAYOUT.gapAfterH1 });
                var email = Array.prototype.filter.call(node.childNodes, function (child) {
                    return child.nodeType === Node.TEXT_NODE;
                }).map(function (child) { return child.textContent; }).join(" ").replace(/\s+/g, " ").trim();
                if (email) writeText(email, { size: LAYOUT.sizeEmail, gapAfter: LAYOUT.gapAfterEmail });
            } else if (node.tagName === "CV-SECTION") {
                var h2 = node.querySelector(":scope > h2");
                write(runsFrom(h2, { fontStyle: "bold" }), {
                    size: LAYOUT.sizeH2,
                    gapBefore: LAYOUT.gapBeforeSection,
                    rule: true,
                    keepWithNext: true
                });
                Array.prototype.forEach.call(node.children, function (child) {
                    if (child.tagName === "CV-SUBSECTION") renderSubsection(child);
                    else if (child.tagName === "UL") renderList(child, 0);
                });
            } else if (node.tagName === "NOTE") {
                var note = node.textContent.replace(/\s+/g, " ").trim();
                if (note) writeText(note, { size: LAYOUT.sizeNote, color: MUTED, gapBefore: LAYOUT.gapBeforeNote });
            }
        });

        doc.setProperties({
            title: "Liviu Florescu - CV",
            author: "Liviu Florescu",
            subject: "Curriculum vitae"
        });
        return doc;
    }

    function downloadCvPdf() {
        buildCvPdf().save("liviu-florescu-cv.pdf");
    }

    document.getElementById("download-pdf").addEventListener("click", downloadCvPdf);
    window.buildCvPdf = buildCvPdf;
})();