package de.cozydiary.core;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Argon2id (Version 0x13) nach RFC 9106 – eigenständige Implementierung inkl. BLAKE2b.
 * Liefert bitgleich dieselben Schlüssel wie die Python-Bibliothek "cryptography" am PC.
 * Die Lanes eines Abschnitts werden parallel berechnet.
 */
public final class Argon2id {
    private Argon2id() {}

    private static final int VERSION = 0x13;
    private static final int TYPE_ID = 2;
    private static final int SYNC_POINTS = 4;
    private static final int BLOCK_LONGS = 128;

    public static byte[] derive(byte[] password, byte[] salt, int iterations, int memoryKiB, int lanes, int tagLen) {
        int mPrime = 4 * lanes * (memoryKiB / (4 * lanes));
        int laneLength = mPrime / lanes;
        int segmentLength = laneLength / SYNC_POINTS;
        long[] mem = new long[mPrime * BLOCK_LONGS];

        // H0
        Blake2b h = new Blake2b(64);
        h.update(le32(lanes)); h.update(le32(tagLen)); h.update(le32(memoryKiB)); h.update(le32(iterations));
        h.update(le32(VERSION)); h.update(le32(TYPE_ID));
        h.update(le32(password.length)); h.update(password);
        h.update(le32(salt.length)); h.update(salt);
        h.update(le32(0));
        h.update(le32(0));
        byte[] h0 = h.digest();

        for (int l = 0; l < lanes; l++) {
            for (int j = 0; j < 2; j++) {
                byte[] in = new byte[72];
                System.arraycopy(h0, 0, in, 0, 64);
                System.arraycopy(le32(j), 0, in, 64, 4);
                System.arraycopy(le32(l), 0, in, 68, 4);
                byte[] blk = hPrime(in, 1024);
                int off = (l * laneLength + j) * BLOCK_LONGS;
                for (int k = 0; k < BLOCK_LONGS; k++) mem[off + k] = le64(blk, k * 8);
            }
        }

        final int fLanes = lanes, fIter = iterations;
        for (int pass = 0; pass < iterations; pass++) {
            for (int slice = 0; slice < SYNC_POINTS; slice++) {
                final int fp = pass, fs = slice;
                if (lanes == 1) {
                    fillSegment(mem, fp, 0, fs, fLanes, laneLength, segmentLength, mPrime, fIter);
                    continue;
                }
                List<Thread> threads = new ArrayList<>();
                final RuntimeException[] err = new RuntimeException[1];
                for (int l = 0; l < lanes; l++) {
                    final int fl = l;
                    Thread t = new Thread(() -> {
                        try {
                            fillSegment(mem, fp, fl, fs, fLanes, laneLength, segmentLength, mPrime, fIter);
                        } catch (RuntimeException ex) {
                            err[0] = ex;
                        }
                    });
                    threads.add(t);
                    t.start();
                }
                for (Thread t : threads) {
                    try { t.join(); } catch (InterruptedException ie) { Thread.currentThread().interrupt(); throw new IllegalStateException(ie); }
                }
                if (err[0] != null) throw err[0];
            }
        }

        long[] c = new long[BLOCK_LONGS];
        for (int l = 0; l < lanes; l++) {
            int off = (l * laneLength + laneLength - 1) * BLOCK_LONGS;
            for (int k = 0; k < BLOCK_LONGS; k++) c[k] ^= mem[off + k];
        }
        byte[] cb = new byte[1024];
        for (int k = 0; k < BLOCK_LONGS; k++) putLe64(cb, k * 8, c[k]);
        java.util.Arrays.fill(mem, 0L);
        return hPrime(cb, tagLen);
    }

    public static byte[] derive(String password, byte[] salt, int iterations, int memoryKiB, int lanes) {
        return derive(password.getBytes(StandardCharsets.UTF_8), salt, iterations, memoryKiB, lanes, 32);
    }

    private static void fillSegment(long[] mem, int pass, int lane, int slice, int lanes, int laneLength,
                                    int segmentLength, int mPrime, int passes) {
        boolean dataIndependent = pass == 0 && slice < SYNC_POINTS / 2;
        long[] zero = new long[BLOCK_LONGS];
        long[] input = new long[BLOCK_LONGS];
        long[] address = new long[BLOCK_LONGS];
        if (dataIndependent) {
            input[0] = pass; input[1] = lane; input[2] = slice; input[3] = mPrime; input[4] = passes; input[5] = TYPE_ID;
        }
        int start = 0;
        if (pass == 0 && slice == 0) {
            start = 2;
            if (dataIndependent) nextAddresses(zero, input, address);
        }
        int currOffset = lane * laneLength + slice * segmentLength + start;
        int prevOffset = (currOffset % laneLength == 0) ? currOffset + laneLength - 1 : currOffset - 1;
        long[] tmpPrev = new long[BLOCK_LONGS];
        long[] tmpRef = new long[BLOCK_LONGS];
        long[] tmpCur = new long[BLOCK_LONGS];
        for (int i = start; i < segmentLength; i++, currOffset++, prevOffset++) {
            if (currOffset % laneLength == 1) prevOffset = currOffset - 1;
            long pseudoRand;
            if (dataIndependent) {
                if (i % BLOCK_LONGS == 0) nextAddresses(zero, input, address);
                pseudoRand = address[i % BLOCK_LONGS];
            } else {
                pseudoRand = mem[prevOffset * BLOCK_LONGS];
            }
            int refLane = (int) Long.remainderUnsigned(pseudoRand >>> 32, lanes);
            if (pass == 0 && slice == 0) refLane = lane;
            int refIndex = indexAlpha(pass, slice, i, pseudoRand & 0xFFFFFFFFL, refLane == lane, laneLength, segmentLength);
            int refOffset = laneLength * refLane + refIndex;
            System.arraycopy(mem, prevOffset * BLOCK_LONGS, tmpPrev, 0, BLOCK_LONGS);
            System.arraycopy(mem, refOffset * BLOCK_LONGS, tmpRef, 0, BLOCK_LONGS);
            System.arraycopy(mem, currOffset * BLOCK_LONGS, tmpCur, 0, BLOCK_LONGS);
            fillBlock(tmpPrev, tmpRef, tmpCur, pass != 0);
            System.arraycopy(tmpCur, 0, mem, currOffset * BLOCK_LONGS, BLOCK_LONGS);
        }
    }

    private static int indexAlpha(int pass, int slice, int index, long j1, boolean sameLane, int laneLength, int segmentLength) {
        long refArea;
        if (pass == 0) {
            if (slice == 0) refArea = index - 1;
            else if (sameLane) refArea = (long) slice * segmentLength + index - 1;
            else refArea = (long) slice * segmentLength + (index == 0 ? -1 : 0);
        } else {
            if (sameLane) refArea = laneLength - segmentLength + index - 1;
            else refArea = laneLength - segmentLength + (index == 0 ? -1 : 0);
        }
        long rel = (j1 * j1) >>> 32;
        rel = refArea - 1 - ((refArea * rel) >>> 32);
        long startPos = 0;
        if (pass != 0) startPos = (slice == SYNC_POINTS - 1) ? 0 : (long) (slice + 1) * segmentLength;
        return (int) ((startPos + rel) % laneLength);
    }

    private static void nextAddresses(long[] zero, long[] input, long[] address) {
        input[6]++;
        long[] tmp = new long[BLOCK_LONGS];
        System.arraycopy(address, 0, tmp, 0, BLOCK_LONGS);
        fillBlockInto(zero, input, address, false);
        fillBlockInto(zero, address.clone(), address, false);
    }

    /** next = G(prev, ref) [XOR next, ab dem 2. Durchlauf] */
    private static void fillBlock(long[] prev, long[] ref, long[] next, boolean withXor) {
        fillBlockInto(prev, ref, next, withXor);
    }

    private static void fillBlockInto(long[] prev, long[] ref, long[] next, boolean withXor) {
        long[] r = new long[BLOCK_LONGS];
        long[] tmp = new long[BLOCK_LONGS];
        for (int k = 0; k < BLOCK_LONGS; k++) {
            r[k] = ref[k] ^ prev[k];
            tmp[k] = withXor ? r[k] ^ next[k] : r[k];
        }
        for (int i = 0; i < 8; i++) {
            int b = 16 * i;
            round(r, b, b + 1, b + 2, b + 3, b + 4, b + 5, b + 6, b + 7, b + 8, b + 9, b + 10, b + 11, b + 12, b + 13, b + 14, b + 15);
        }
        for (int i = 0; i < 8; i++) {
            int b = 2 * i;
            round(r, b, b + 1, b + 16, b + 17, b + 32, b + 33, b + 48, b + 49, b + 64, b + 65, b + 80, b + 81, b + 96, b + 97, b + 112, b + 113);
        }
        for (int k = 0; k < BLOCK_LONGS; k++) next[k] = tmp[k] ^ r[k];
    }

    private static void round(long[] v, int v0, int v1, int v2, int v3, int v4, int v5, int v6, int v7,
                              int v8, int v9, int v10, int v11, int v12, int v13, int v14, int v15) {
        g(v, v0, v4, v8, v12); g(v, v1, v5, v9, v13); g(v, v2, v6, v10, v14); g(v, v3, v7, v11, v15);
        g(v, v0, v5, v10, v15); g(v, v1, v6, v11, v12); g(v, v2, v7, v8, v13); g(v, v3, v4, v9, v14);
    }

    private static long fBlaMka(long x, long y) {
        return x + y + 2 * ((x & 0xFFFFFFFFL) * (y & 0xFFFFFFFFL));
    }

    private static void g(long[] v, int a, int b, int c, int d) {
        v[a] = fBlaMka(v[a], v[b]); v[d] = Long.rotateRight(v[d] ^ v[a], 32);
        v[c] = fBlaMka(v[c], v[d]); v[b] = Long.rotateRight(v[b] ^ v[c], 24);
        v[a] = fBlaMka(v[a], v[b]); v[d] = Long.rotateRight(v[d] ^ v[a], 16);
        v[c] = fBlaMka(v[c], v[d]); v[b] = Long.rotateRight(v[b] ^ v[c], 63);
    }

    /** Variable-Length-Hash H' aus RFC 9106. */
    static byte[] hPrime(byte[] x, int outLen) {
        byte[] lenPrefixed = new byte[4 + x.length];
        System.arraycopy(le32(outLen), 0, lenPrefixed, 0, 4);
        System.arraycopy(x, 0, lenPrefixed, 4, x.length);
        if (outLen <= 64) return Blake2b.hash(lenPrefixed, outLen);
        byte[] out = new byte[outLen];
        int r = (outLen + 31) / 32 - 2;
        byte[] v = Blake2b.hash(lenPrefixed, 64);
        System.arraycopy(v, 0, out, 0, 32);
        int pos = 32;
        for (int i = 1; i < r; i++) {
            v = Blake2b.hash(v, 64);
            System.arraycopy(v, 0, out, pos, 32);
            pos += 32;
        }
        v = Blake2b.hash(v, outLen - 32 * r);
        System.arraycopy(v, 0, out, pos, v.length);
        return out;
    }

    static byte[] le32(int v) {
        return new byte[]{(byte) v, (byte) (v >>> 8), (byte) (v >>> 16), (byte) (v >>> 24)};
    }

    static long le64(byte[] b, int o) {
        long r = 0;
        for (int i = 7; i >= 0; i--) r = (r << 8) | (b[o + i] & 0xFFL);
        return r;
    }

    static void putLe64(byte[] b, int o, long v) {
        for (int i = 0; i < 8; i++) b[o + i] = (byte) (v >>> (8 * i));
    }

    /** BLAKE2b ohne Schlüssel (RFC 7693). */
    static final class Blake2b {
        private static final long[] IV = {
            0x6a09e667f3bcc908L, 0xbb67ae8584caa73bL, 0x3c6ef372fe94f82bL, 0xa54ff53a5f1d36f1L,
            0x510e527fade682d1L, 0x9b05688c2b3e6c1fL, 0x1f83d9abfb41bd6bL, 0x5be0cd19137e2179L};
        private static final int[][] SIGMA = {
            {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15},
            {14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3},
            {11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4},
            {7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8},
            {9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13},
            {2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9},
            {12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11},
            {13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10},
            {6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5},
            {10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0}};

        private final long[] h = new long[8];
        private final byte[] buf = new byte[128];
        private int bufLen = 0;
        private long counter = 0;
        private final int outLen;

        Blake2b(int outLen) {
            this.outLen = outLen;
            System.arraycopy(IV, 0, h, 0, 8);
            h[0] ^= 0x01010000L ^ outLen;
        }

        static byte[] hash(byte[] in, int outLen) {
            Blake2b b = new Blake2b(outLen);
            b.update(in);
            return b.digest();
        }

        void update(byte[] in) {
            int off = 0, len = in.length;
            while (len > 0) {
                if (bufLen == 128) {
                    counter += 128;
                    compress(buf, false);
                    bufLen = 0;
                }
                int n = Math.min(128 - bufLen, len);
                System.arraycopy(in, off, buf, bufLen, n);
                bufLen += n; off += n; len -= n;
            }
        }

        byte[] digest() {
            counter += bufLen;
            for (int i = bufLen; i < 128; i++) buf[i] = 0;
            compress(buf, true);
            byte[] out = new byte[64];
            for (int i = 0; i < 8; i++) putLe64(out, i * 8, h[i]);
            byte[] r = new byte[outLen];
            System.arraycopy(out, 0, r, 0, outLen);
            return r;
        }

        private void compress(byte[] block, boolean last) {
            long[] m = new long[16];
            for (int i = 0; i < 16; i++) m[i] = le64(block, i * 8);
            long[] v = new long[16];
            System.arraycopy(h, 0, v, 0, 8);
            System.arraycopy(IV, 0, v, 8, 8);
            v[12] ^= counter;
            if (last) v[14] = ~v[14];
            for (int r = 0; r < 12; r++) {
                int[] s = SIGMA[r % 10];
                mix(v, 0, 4, 8, 12, m[s[0]], m[s[1]]);
                mix(v, 1, 5, 9, 13, m[s[2]], m[s[3]]);
                mix(v, 2, 6, 10, 14, m[s[4]], m[s[5]]);
                mix(v, 3, 7, 11, 15, m[s[6]], m[s[7]]);
                mix(v, 0, 5, 10, 15, m[s[8]], m[s[9]]);
                mix(v, 1, 6, 11, 12, m[s[10]], m[s[11]]);
                mix(v, 2, 7, 8, 13, m[s[12]], m[s[13]]);
                mix(v, 3, 4, 9, 14, m[s[14]], m[s[15]]);
            }
            for (int i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i + 8];
        }

        private static void mix(long[] v, int a, int b, int c, int d, long x, long y) {
            v[a] = v[a] + v[b] + x; v[d] = Long.rotateRight(v[d] ^ v[a], 32);
            v[c] = v[c] + v[d];     v[b] = Long.rotateRight(v[b] ^ v[c], 24);
            v[a] = v[a] + v[b] + y; v[d] = Long.rotateRight(v[d] ^ v[a], 16);
            v[c] = v[c] + v[d];     v[b] = Long.rotateRight(v[b] ^ v[c], 63);
        }
    }
}
