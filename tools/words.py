"""The word check behind `npm run words`: tools/words.mjs starts it (and explains the one-time setup).

Reads the game's lines as JSON on stdin – [{key, text, sample, child, hannes, half}] – and prints the doubtful ones:
  1. grammar and spelling by GreynirCorrect (Miðeind's checker; its own messages are in Icelandic),
  2. word forms that BÍN (Árnastofnun's inflection data) does not know,
  3. a number and the words after it: {n} is tried as 1, 2, 5 and 21 (Icelandic: 1, 21, 31 … take the singular);
     half of a [one, many] pair (half 'one' or 'many') only with the numbers the game shows it for,
  4. reading level for the player: long words, Hannes lines over 7 words, long sentences.
It only reads and prints; the owner decides each line."""

import json
import re
import sys

import reynir_correct as greynir
from islenska import Bin
from reynir_correct.errtokenizer import settings_or_default

# The game's own words that BÍN doesn't have: not reported as unknown, and GreynirCorrect leaves them alone
GAME_WORDS = {"RobotAmI", "iPad", "servó", "Servó", "servóið", "Servóið", "servói", "servós", "Zzz", "vúúss",
              "Túrbó", "Túrkís", "Perídót", "klst"}
BIN = Bin()
SETTINGS = settings_or_default()
CHECKER = greynir.GreynirCorrect(SETTINGS, greynir.CorrectionPipeline("", SETTINGS, ignore_wordlist=GAME_WORDS))

# GreynirCorrect notes we skip: "not Icelandic" (robot names), "write abbreviations out" (klst., mín. on a small
# screen), "avoid exclamation marks" (fine in a game for a child), "a sentence starts with a capital" (many lines are
# pieces the game puts inside a sentence)
IGNORED = {"E004", "E006", "E007", "Z002"}
# What a GreynirCorrect code is about, in plain English, by its first letters (P_ codes are grammar patterns)
KINDS = {"S": "spelling", "ASL": "typo", "U": "unknown word", "C": "compound word", "P": "grammar", "E": "sentence",
         "Z": "capital letter", "N": "punctuation", "A": "abbreviation", "W": "word choice", "Y": "style",
         "T": "taboo word", "R": "rare word"}
NUMBERS = (1, 2, 5, 21)
GENDERS = {"kk", "kvk", "hk"}           # BÍN's word classes for nouns: masculine, feminine, neuter
LITTLE = {"fs", "st", "nhm"}            # preposition, conjunction, infinitive mark: end the words after a number
COUNT = re.compile(r"\{(\w+)\}")
WORD = re.compile(r"[^\W\d_]+")
LONG_WORD = 12          # letters: longer words are flagged in the player's lines
HANNES_WORDS = 7        # the most words in a Hannes line (DESIGN: ≤ 7 words)
LONG_SENTENCE = 12      # words: a longer sentence in any other line he reads is flagged


def kind(code):
    """What a GreynirCorrect code is about, in plain English."""
    return next((name for start, name in sorted(KINDS.items(), key=lambda kv: -len(kv[0])) if code.startswith(start)),
                "other")


def checked(text):
    """GreynirCorrect's notes on a text: [(severity, what it says)]. A label or a piece of a sentence is not expected
    to parse, so 'could not parse' is only kept for whole sentences."""
    notes = []
    for paragraph in greynir.check(text, CHECKER):
        for sentence in paragraph:
            is_sentence = len(WORD.findall(sentence.text)) >= 3 and sentence.text.rstrip()[-1:] in ".!?…"
            for a in sentence.annotations:
                if a.code.removesuffix("/w") in IGNORED or (a.code == "E001" and not is_sentence):
                    continue
                words = " ".join(t.original.strip() or t.txt for t in sentence.tokens[a.start:a.end + 1])
                about = sentence.text if a.code == "E001" else words
                fix = f" → {a.suggest}" if a.suggest and a.suggest != words else ""
                if a.code.startswith(("S", "ASL", "W")) and not fix:
                    continue          # a "correction" to the same word
                detail = f" ({a.detail})" if a.detail else ""
                notes.append((severity(a.code, words), f"{kind(a.code)} [{a.code}] «{about}»: {a.text}{detail}{fix}"))
    return notes


def severity(code, words):
    """How sure a GreynirCorrect note is. 'likely wrong': a grammar pattern, or a spelling fix for a word BÍN doesn't
    know. 'worth a look': a sentence it could not parse, an unknown word, or a spelling or word-choice fix for a word
    that does exist (the checker guesses another word was meant – sometimes right, often a compound it didn't know).
    'style': its other warnings."""
    if code.startswith(("S", "ASL", "W")):
        return "worth a look" if all(BIN.lookup(w)[1] for w in WORD.findall(words)) else "likely wrong"
    if code.startswith("P_"):
        return "likely wrong"
    if code == "E001" or code[0] in "UR":
        return "worth a look"
    return "style"


def unknown(text):
    """The words in a text that BÍN does not know, not even as a compound (single letters and game words skipped)."""
    return [w for w in WORD.findall(text) if len(w) > 1 and w not in GAME_WORDS and not BIN.lookup(w)[1]]


def forms(word, nouns=True):
    """A word's readings in BÍN that must agree with a number: {(gender, case, number): the BÍN entry}, from
    adjectives and past participles, and from nouns too when `nouns` is set."""
    found = {}
    for e in BIN.lookup(word)[1]:
        if e.ofl in GENDERS and nouns:
            gender = e.ofl.upper()
        elif e.ofl == "lo" or (e.ofl == "so" and e.mark.startswith("LHÞT")):
            g = re.search(r"-(KK|KVK|HK)-", e.mark)
            gender = g and g.group(1)
        else:
            continue
        cn = re.search(r"(NF|ÞGF|ÞF|EF)(ET|FT)", e.mark)
        if gender and cn:
            found.setdefault((gender, cn.group(1), cn.group(2)), e)
    return found


def is_noun_only(kinds):
    """True when a word's BÍN word classes make it a noun and never an adjective or participle (a verb reading, like
    'sinnum' from 'sinna', doesn't count)."""
    return bool(kinds & GENDERS) and kinds <= GENDERS | {"so"}


def after_count(rest):
    """The words right after a number that must agree with it, as [(word, its readings)]: at most 3, up to
    punctuation, a little word (a preposition like 'án', a conjunction …) or a second noun ("ábendingum Hannesar"
    stops before Hannesar). One word is the noun (the first that can only be a noun, else the last that can be one);
    the rest are read as adjectives ("ný vélmenni", "hlutir notaðir")."""
    words = []                              # [(word, its word classes in BÍN)]
    for w in re.match(r"(?:\s+[^\W\d_]+)*", rest).group(0).split()[:3]:
        kinds = {e.ofl for e in BIN.lookup(w)[1]}
        if not forms(w) or kinds & LITTLE or (is_noun_only(kinds) and any(is_noun_only(k) for _, k in words)):
            break
        words.append((w, kinds))
    noun_only = [i for i, (_, kinds) in enumerate(words) if is_noun_only(kinds)]
    can_be_noun = [i for i, (_, kinds) in enumerate(words) if kinds & GENDERS]
    head = noun_only[0] if noun_only else can_be_noun[-1] if can_be_noun else None
    phrase = []
    for i, (w, _) in enumerate(words):
        readings = forms(w, nouns=i == head)
        if not readings:
            break
        phrase.append((w, readings))
    return phrase


def agree(phrase, number, wanted):
    """The (gender, case) readings in `wanted` where every word of the phrase has a form in that number."""
    return [gc for gc in wanted if all((*gc, number) in readings for _, readings in phrase)]


def fixed(phrase, gender, case, number):
    """The phrase changed to the given number in BÍN, keeping each word's gender, case and kind; None if not found."""
    out = []
    for w, readings in phrase:
        e = next(e for (g, c, _), e in readings.items() if (g, c) == (gender, case))
        mark = re.sub(r"(NF|ÞGF|ÞF|EF)(ET|FT)", case + number, e.mark, count=1)
        extra = (gender,) if e.ofl in ("lo", "so") else ()
        match = [v.bmynd for v in BIN.lookup_variants(w, e.ofl, (case, number, *extra), lemma=e.ord) if v.mark == mark]
        if not match:
            return None
        out.append(match[0])
    return " ".join(out)


def agreement(line):
    """Numbers against the words after them: each count placeholder is tried as 1, 2, 5 and 21. The case and gender
    meant are read from the line as written (with more than one); the words must then have the right number for each
    n. Returns [(n or None, the sentence, what to try)]: n = None when the words don't even agree with each other."""
    problems = []
    for m in COUNT.finditer(line["sample"]):
        rest = line["sample"][m.end():]
        if rest.startswith("."):
            continue                       # "{n}." is an ordinal (3. tilraun): nothing to agree with
        phrase = after_count(rest)
        if not phrase:
            continue
        everything = sorted({(g, c) for _, readings in phrase for (g, c, _) in readings})
        wanted = agree(phrase, "FT", everything) or agree(phrase, "ET", everything)
        if not wanted:
            words = " ".join(w for w, _ in phrase)
            problems.append((None, with_count(line["sample"], 3), f"BÍN has no reading where «{words}» agree"
                             " with each other (is each word the form you meant?)"))
            continue
        for n in NUMBERS:
            number = "ET" if n % 10 == 1 and n % 100 != 11 else "FT"
            shown = {"one": "ET", "many": "FT"}.get(line["half"], number)   # a pair's half is shown for these only
            if shown != number or agree(phrase, number, wanted):
                continue
            fixes = list(dict.fromkeys(f for g, c in wanted if (f := fixed(phrase, g, c, number))))
            words = " ".join(w for w, _ in phrase)
            problems.append((n, with_count(line["sample"], n), fixes and f"try {words} → {' / '.join(fixes)}"))
    return problems


def with_count(sample, n):
    """The sample with every count placeholder set to n."""
    return COUNT.sub(str(n), sample)


def reading(line):
    """Reading-level flags for a line the player reads: long words, too many words for Hannes, long sentences."""
    if not line["child"]:
        return []
    text = with_count(line["sample"], 3)
    flags = [f"long word: {w} ({len(w)} letters)" for w in WORD.findall(text) if len(w) > LONG_WORD]
    words = len(re.findall(r"\S*\w\S*", text))
    if line["hannes"] and words > HANNES_WORDS:
        flags.append(f"Hannes line has {words} words (at most {HANNES_WORDS})")
    for sentence in re.split(r"(?<=[.!?…])\s+", text):
        count = len(re.findall(r"\S*\w\S*", sentence))
        if not line["hannes"] and count > LONG_SENTENCE:
            flags.append(f"long sentence: {count} words")
    return flags


def report(lines):
    """Check every line and print the findings, grouped by how sure they are."""
    groups = {"likely wrong": [], "worth a look": [], "style": []}
    unknown_words, reading_flags = {}, []
    for line in lines:
        text = with_count(line["sample"], 3)
        for level, what in checked(text):
            groups[level].append((line, what))
        for n, shown, fix in agreement(line):
            at = f", n = {n}" if n else ""
            groups["likely wrong"].append((line, f"number agreement{at}: «{shown}»" + (f" – {fix}" if fix else "")))
        for w in unknown(text):
            unknown_words.setdefault(w, []).append(line["key"])
        reading_flags += [(line, f) for f in reading(line)]

    print(f"RobotAmI words: {len(lines)} lines checked (counts tried as {', '.join(map(str, NUMBERS))}; other placeholders"
          " filled with samples, see tools/words.mjs)\n")
    for name, found in groups.items():
        print(f"== {name.upper()} ({len(found)}) ==")
        for line, what in found:
            print(f"  {line['key']}  “{line['text']}”\n      {what}")
        print()
    print(f"== NOT IN BÍN ({len(unknown_words)} words; game words and names are expected here) ==")
    for w, keys in sorted(unknown_words.items(), key=lambda kv: kv[0].lower()):
        print(f"  {w}: {', '.join(keys[:4])}{' …' if len(keys) > 4 else ''}")
    print(f"\n== READING LEVEL ({len(reading_flags)}) ==")
    for line, flag in reading_flags:
        print(f"  {line['key']}  “{line['text']}”\n      {flag}")


if __name__ == "__main__":
    report(json.loads(sys.stdin.read()))
