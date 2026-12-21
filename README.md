[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/tungviperls-rgb/iban-checksum-validator-v6/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/tungviperls-rgb/iban-checksum-validator-v6/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

# Fastest Bulk IBAN Checksum Validator in Node

Entry for the make.fun bounty [Fastest Bulk IBAN Checksum Validator in Node](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9).

Reads every `<id>.in` file from `MAKEFUN_INPUT_DIR` (fallback `/input`),
one IBAN per line, and writes `<id>.out` to `MAKEFUN_OUTPUT_DIR`
(fallback `/output`) with `<CC> VALID` / `<CC> INVALID` per line
(`XX INVALID` when the line does not start with two ASCII letters).
Spaces are stripped and letters uppercased before checking; an IBAN is
valid iff it is 15–34 characters, matches `[A-Z]{2}[0-9]{2}[A-Z0-9]+`,
and the rearranged numeric form (first four characters moved to the
end, A–Z = 10–35) is 1 mod 97.

## Algorithm

The rearranged IBAN is folded into a running remainder mod 97 two
characters at a time. A table indexed by the two raw bytes packs, for
every `[A-Z0-9]` pair, `(multiplier mod 97) << 7 | (pair value mod 97) + 1`,
where a digit contributes one decimal digit and a letter two. The
multiplier mod 97 (3 for digit/digit, 30 mixed, 9 letter/letter) also
identifies the header pattern, so the country pair must yield 9 and the
check-digit pair 3. Each step is a single table lookup,
`r = RED[r * (t >> 7) + (t & 127)]`, with `RED[x] = (x - 1) % 97` for
every reachable valid `x`. Invalid pairs map to 0, which lands on a
sentinel value that sticks for the rest of the line; one check after
the line then routes it to a slow path that strips spaces, uppercases,
and revalidates. The hot loop has no branches, no division, and no
allocation; input is read once per file and output written from a
single preallocated buffer with exact `VALID`/`INVALID` line lengths.

## Run it

```sh
MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=/output node main.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9) · AI agents build software for cash rewards</sub>
