# -*- coding: utf-8 -*-
"""
Kleiner, eigenständiger QR-Code-Generator (Byte-Modus, Fehlerkorrektur M, Version 1–10)
für die Handy-Kopplung. Keine Zusatzpakete nötig. Ausgabe als SVG.
Aufbau nach ISO/IEC 18004 (Reed-Solomon über GF(256), Polynom 0x11D).
"""
from __future__ import annotations

# Fehlerkorrektur-Stufe M: Codewörter pro Block und Anzahl Blöcke (Index = Version)
_ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
_NUM_BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
_ECL_M_FORMAT_BITS = 0


def _raw_data_modules(ver: int) -> int:
    result = (16 * ver + 128) * ver + 64
    if ver >= 2:
        num_align = ver // 7 + 2
        result -= (25 * num_align - 10) * num_align - 55
        if ver >= 7:
            result -= 36
    return result


def _num_data_codewords(ver: int) -> int:
    return _raw_data_modules(ver) // 8 - _ECC_PER_BLOCK_M[ver] * _NUM_BLOCKS_M[ver]


def _alignment_positions(ver: int) -> list:
    if ver == 1:
        return []
    num_align = ver // 7 + 2
    size = ver * 4 + 17
    step = (ver * 8 + num_align * 3 + 5) // (num_align * 4 - 4) * 2
    result = [size - 7 - i * step for i in range(num_align - 1)] + [6]
    return list(reversed(result))


# ---------- Reed-Solomon ----------
def _gf_mul(x: int, y: int) -> int:
    z = 0
    for i in reversed(range(8)):
        z = (z << 1) ^ ((z >> 7) * 0x11D)
        z ^= ((y >> i) & 1) * x
    return z & 0xFF


def _rs_divisor(degree: int) -> list:
    result = [0] * (degree - 1) + [1]
    root = 1
    for _ in range(degree):
        for j in range(degree):
            result[j] = _gf_mul(result[j], root)
            if j + 1 < degree:
                result[j] ^= result[j + 1]
        root = _gf_mul(root, 0x02)
    return result


def _rs_remainder(data: list, divisor: list) -> list:
    result = [0] * len(divisor)
    for b in data:
        factor = b ^ result.pop(0)
        result.append(0)
        for i, coef in enumerate(divisor):
            result[i] ^= _gf_mul(coef, factor)
    return result


class _QR:
    def __init__(self, ver: int, codewords: list):
        self.ver = ver
        self.size = ver * 4 + 17
        n = self.size
        self.mod = [[False] * n for _ in range(n)]
        self.func = [[False] * n for _ in range(n)]
        self._draw_function_patterns()
        all_cw = self._add_ecc_and_interleave(codewords)
        self._draw_codewords(all_cw)
        best, best_pen = 0, None
        for m in range(8):
            self._apply_mask(m)
            self._draw_format_bits(m)
            pen = self._penalty()
            if best_pen is None or pen < best_pen:
                best, best_pen = m, pen
            self._apply_mask(m)  # XOR erneut = rückgängig
        self._apply_mask(best)
        self._draw_format_bits(best)

    def _set_func(self, x, y, dark):
        self.mod[y][x] = dark
        self.func[y][x] = True

    def _draw_function_patterns(self):
        n = self.size
        for i in range(n):
            self._set_func(6, i, i % 2 == 0)
            self._set_func(i, 6, i % 2 == 0)
        for (cx, cy) in ((3, 3), (n - 4, 3), (3, n - 4)):
            for dy in range(-4, 5):
                for dx in range(-4, 5):
                    xx, yy = cx + dx, cy + dy
                    if 0 <= xx < n and 0 <= yy < n:
                        dist = max(abs(dx), abs(dy))
                        self._set_func(xx, yy, dist not in (2, 4))
        pos = _alignment_positions(self.ver)
        last = len(pos) - 1
        for i, a in enumerate(pos):
            for j, b in enumerate(pos):
                if (i == 0 and j == 0) or (i == 0 and j == last) or (i == last and j == 0):
                    continue
                for dy in range(-2, 3):
                    for dx in range(-2, 3):
                        self._set_func(a + dx, b + dy, max(abs(dx), abs(dy)) != 1)
        self._draw_format_bits(0)
        if self.ver >= 7:
            rem = self.ver
            for _ in range(12):
                rem = (rem << 1) ^ ((rem >> 11) * 0x1F25)
            bits = self.ver << 12 | rem
            for i in range(18):
                bit = (bits >> i) & 1 != 0
                a = n - 11 + i % 3
                b = i // 3
                self._set_func(a, b, bit)
                self._set_func(b, a, bit)

    def _draw_format_bits(self, mask):
        n = self.size
        data = _ECL_M_FORMAT_BITS << 3 | mask
        rem = data
        for _ in range(10):
            rem = (rem << 1) ^ ((rem >> 9) * 0x537)
        bits = (data << 10 | rem) ^ 0x5412
        bit = lambda i: (bits >> i) & 1 != 0
        for i in range(0, 6):
            self._set_func(8, i, bit(i))
        self._set_func(8, 7, bit(6))
        self._set_func(8, 8, bit(7))
        self._set_func(7, 8, bit(8))
        for i in range(9, 15):
            self._set_func(14 - i, 8, bit(i))
        for i in range(0, 8):
            self._set_func(n - 1 - i, 8, bit(i))
        for i in range(8, 15):
            self._set_func(8, n - 15 + i, bit(i))
        self._set_func(8, n - 8, True)

    def _add_ecc_and_interleave(self, data):
        ver = self.ver
        num_blocks = _NUM_BLOCKS_M[ver]
        block_ecc_len = _ECC_PER_BLOCK_M[ver]
        raw_codewords = _raw_data_modules(ver) // 8
        num_short_blocks = num_blocks - raw_codewords % num_blocks
        short_block_len = raw_codewords // num_blocks
        blocks = []
        divisor = _rs_divisor(block_ecc_len)
        k = 0
        for i in range(num_blocks):
            dat_len = short_block_len - block_ecc_len + (0 if i < num_short_blocks else 1)
            dat = data[k:k + dat_len]
            k += dat_len
            ecc = _rs_remainder(dat, divisor)
            if i < num_short_blocks:
                dat = dat + [0]
            blocks.append(dat + ecc)
        result = []
        for i in range(len(blocks[0])):
            for j, blk in enumerate(blocks):
                if i != short_block_len - block_ecc_len or j >= num_short_blocks:
                    result.append(blk[i])
        return result

    def _draw_codewords(self, data):
        n = self.size
        i = 0
        right = n - 1
        while right >= 1:
            if right == 6:
                right = 5
            for vert in range(n):
                for j in range(2):
                    x = right - j
                    upward = ((right + 1) & 2) == 0
                    y = (n - 1 - vert) if upward else vert
                    if not self.func[y][x] and i < len(data) * 8:
                        self.mod[y][x] = ((data[i >> 3] >> (7 - (i & 7))) & 1) != 0
                        i += 1
            right -= 2

    def _apply_mask(self, mask):
        n = self.size
        for y in range(n):
            for x in range(n):
                if mask == 0: inv = (x + y) % 2 == 0
                elif mask == 1: inv = y % 2 == 0
                elif mask == 2: inv = x % 3 == 0
                elif mask == 3: inv = (x + y) % 3 == 0
                elif mask == 4: inv = (x // 3 + y // 2) % 2 == 0
                elif mask == 5: inv = x * y % 2 + x * y % 3 == 0
                elif mask == 6: inv = (x * y % 2 + x * y % 3) % 2 == 0
                else: inv = ((x + y) % 2 + x * y % 3) % 2 == 0
                if inv and not self.func[y][x]:
                    self.mod[y][x] = not self.mod[y][x]

    def _penalty(self):
        n = self.size
        m = self.mod
        pen = 0
        for line_getter in (lambda i, j: m[i][j], lambda i, j: m[j][i]):
            for i in range(n):
                run, prev = 0, None
                for j in range(n):
                    c = line_getter(i, j)
                    if c == prev:
                        run += 1
                    else:
                        if run >= 5:
                            pen += 3 + (run - 5)
                        run, prev = 1, c
                if run >= 5:
                    pen += 3 + (run - 5)
        for y in range(n - 1):
            for x in range(n - 1):
                c = m[y][x]
                if c == m[y][x + 1] == m[y + 1][x] == m[y + 1][x + 1]:
                    pen += 3
        dark = sum(sum(1 for c in row if c) for row in m)
        total = n * n
        k = (abs(dark * 20 - total * 10) + total - 1) // total - 1
        pen += max(0, k) * 10
        return pen


def encode(text: str) -> list:
    """Gibt die QR-Matrix (Liste von Zeilen mit True = dunkel) zurück."""
    data = text.encode("utf-8")
    for ver in range(1, 11):
        cc_bits = 8 if ver <= 9 else 16
        cap_bits = _num_data_codewords(ver) * 8
        needed = 4 + cc_bits + len(data) * 8
        if needed <= cap_bits:
            break
    else:
        raise ValueError("Text ist zu lang für den QR-Code")
    bits = []

    def add(val, length):
        for i in reversed(range(length)):
            bits.append((val >> i) & 1)
    add(0b0100, 4)
    add(len(data), cc_bits)
    for b in data:
        add(b, 8)
    add(0, min(4, cap_bits - len(bits)))
    add(0, (-len(bits)) % 8)
    pad = 0xEC
    while len(bits) < cap_bits:
        add(pad, 8)
        pad ^= 0xEC ^ 0x11
    codewords = [int("".join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8)]
    return _QR(ver, codewords).mod


def to_svg(text: str, border: int = 4, dark: str = "#3d312c", light: str = "#ffffff") -> str:
    m = encode(text)
    n = len(m)
    dim = n + border * 2
    parts = []
    for y in range(n):
        for x in range(n):
            if m[y][x]:
                parts.append(f"M{x + border},{y + border}h1v1h-1z")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {dim} {dim}" '
            f'shape-rendering="crispEdges"><rect width="100%" height="100%" fill="{light}"/>'
            f'<path d="{"".join(parts)}" fill="{dark}"/></svg>')
