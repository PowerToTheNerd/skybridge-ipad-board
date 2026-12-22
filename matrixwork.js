/*
 * Work out a matrix: the working for a typed-in matrix as whiteboard items, exactly and offline.
 *
 * This is the iPad's copy of the computed kinds in backend/whiteboard.py (row_steps, inverse, product,
 * transform, determinant, eigen, spaces). The PC asks its backend; the iPad app has no backend, so the
 * same steps are built here with the exact fractions of mathcheck.js. Keep the two in step:
 * backend/test_matrixwork.py runs both on the same matrices and fails if they differ.
 *
 * window.SkybridgeMatrixWork = { localStep, checkStep, KINDS }
 */
(function (root, factory) {
  const api = factory(typeof module === "object" && module.exports ? require("./mathcheck.js") : root.SkybridgeMath);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SkybridgeMatrixWork = api;
})(typeof self !== "undefined" ? self : this, (M) => {
  const { Frac } = M;
  const MAX_TRANSFORM_ENTRY = 1000n;
  const MAX_PRODUCT_LINES = 9;
  const TITLES = {
    row_steps: "Row reduction",
    inverse: "Inverse by row reduction",
    product: "Matrix product",
    transform: "What the matrix does",
    determinant: "Determinant",
    eigen: "Eigenvalues and eigenvectors",
    spaces: "Column space and null space",
  };
  // Kinds with working worth showing one step at a time.
  const REVEAL_KINDS = ["row_steps", "inverse", "product"];

  // What is wrong with a typed-in matrix, and which field (rows, by or steps) it is in.
  class LocalStepError extends Error {
    constructor(reason, field = "rows") {
      super(reason);
      this.field = field;
    }
  }

  // ---- exact numbers ---------------------------------------------------------------------------
  const int = (n) => new Frac(BigInt(n));
  const ZERO = int(0);
  const ONE = int(1);
  const sign = (x) => (x.n > 0n ? 1 : x.n < 0n ? -1 : 0);
  const abs = (x) => (x.n < 0n ? x.neg() : x);
  const float = (x) => Number(x.n) / Number(x.d);
  const fmt = (x) => x.toString();
  const term = (x) => (x.n < 0n || x.d !== 1n ? `(${fmt(x)})` : fmt(x));
  const rowName = (x) => (x.d === 1n ? fmt(x) : `(${fmt(x)})`);
  const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
  const identity = (n) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? ONE : ZERO)));
  const sameRow = (a, b) => a.every((x, i) => x.eq(b[i]));
  const clip = (value, limit) => (value == null ? "" : String(value).trim().slice(0, limit));

  function isqrt(n) {
    if (n < 2n) return n;
    let x = BigInt(Math.floor(Math.sqrt(Number(n))));
    while (x * x > n) x -= 1n;
    while ((x + 1n) * (x + 1n) <= n) x += 1n;
    return x;
  }

  // The exact square root of a fraction, or null when it is not a fraction.
  function wholeRoot(value) {
    if (value.n < 0n) return null;
    const top = isqrt(value.n);
    const bottom = isqrt(value.d);
    return top * top === value.n && bottom * bottom === value.d ? new Frac(top, bottom) : null;
  }

  // Three decimal places, written the same way as _approx in backend/whiteboard.py.
  function approx(value) {
    const thousandths = Math.floor(Math.abs(value) * 1000 + 0.5);
    const text = `${Math.floor(thousandths / 1000)}.${String(thousandths % 1000).padStart(3, "0")}`.replace(/0+$/, "").replace(/\.$/, "");
    return value < 0 && thousandths ? `-${text}` : text;
  }

  // The same direction with whole-number entries and a positive lead, e.g. (1/2, -1) -> (1, -2).
  function direction(x, y) {
    const scale = (x.d * y.d) / gcd(x.d, y.d);
    let p = (x.n * scale) / x.d;
    let q = (y.n * scale) / y.d;
    const shared = gcd(p, q) || 1n;
    p /= shared;
    q /= shared;
    if (p < 0n || (p === 0n && q < 0n)) { p = -p; q = -q; }
    return [new Frac(p), new Frac(q)];
  }

  // ---- reading -----------------------------------------------------------------------------------
  // A matrix and where its bar goes: "2, 1 | 5; 1, 3 | 10" is 2x3 with the bar after column 2 (0 = no bar).
  function parseAugmented(value) {
    const text = String(value ?? "");
    if (!text.includes("|")) return [M.parseMatrix(text), 0];
    const rows = text.split(/[;\n]|\\\\/).filter((row) => row.trim());
    if (rows.some((row) => row.split("|").length !== 2)) {
      throw new Error("an augmented matrix needs one | in every row, e.g. 2, 1 | 5; 1, 3 | 10");
    }
    const left = M.parseMatrix(rows.map((row) => row.split("|")[0]).join("; "));
    const right = M.parseMatrix(rows.map((row) => row.split("|")[1]).join("; "));
    if (left.length !== right.length) throw new Error("rows have different lengths");
    const matrix = left.map((row, i) => row.concat(right[i]));
    if (matrix[0].length > M.MAX_SIZE * 2) throw new Error("that augmented matrix is too wide to draw");
    return [matrix, left[0].length];
  }

  function twoByTwo(raw, what) {
    const matrix = M.parseMatrix(String(raw.rows ?? ""));
    if (matrix.length !== 2 || matrix[0].length !== 2) throw new Error(`${what} needs a 2x2 matrix`);
    return matrix;
  }

  // ---- drawn items -------------------------------------------------------------------------------
  function matrixItem(matrix, label = "", highlight = [], bar = 0) {
    const item = { kind: "matrix", rows: matrix.map((row) => row.map(fmt)), brackets: "square", highlight };
    if (label) item.label = label;
    if (bar) item.bar = bar;
    return item;
  }
  const group = (...items) => ({ kind: "group", items });
  const BREAK = { kind: "break" };
  const math = (latex) => ({ kind: "math", latex });
  const column = (vector, label = "") => matrixItem(vector.map((cell) => [cell]), label);

  function stepLabel(step) {
    const swap = /^\s*swap\s*(R\s*\d+)[\s,]+(R\s*\d+)\s*$/i.exec(step);
    if (swap) return `${swap[1]} \u2194 ${swap[2]}`;
    return step.replace(/\*/g, "\u00d7").replace(/-/g, "\u2212").replace(/\u2212>/g, "\u2192");
  }

  // RREF with the row operations used, written as mathcheck.py's rref_with_steps writes them.
  function rrefWithSteps(matrix) {
    const m = matrix.map((row) => row.slice());
    const rows = m.length;
    const cols = m[0].length;
    const steps = [];
    const pivots = [];
    let r = 0;
    for (let c = 0; c < cols; c += 1) {
      let pivot = -1;
      for (let i = r; i < rows; i += 1) if (!m[i][c].isZero()) { pivot = i; break; }
      if (pivot < 0) continue;
      if (pivot !== r) {
        [m[r], m[pivot]] = [m[pivot], m[r]];
        steps.push(`swap R${r + 1} R${pivot + 1}`);
      }
      const lead = m[r][c];
      if (!lead.eq(ONE)) {
        m[r] = m[r].map((x) => x.div(lead));
        steps.push(`R${r + 1} * ${rowName(ONE.div(lead))}`);
      }
      for (let i = 0; i < rows; i += 1) {
        if (i === r || m[i][c].isZero()) continue;
        const factor = m[i][c];
        m[i] = m[i].map((x, j) => x.sub(factor.mul(m[r][j])));
        const amount = abs(factor);
        steps.push(`R${i + 1} ${sign(factor) > 0 ? "-" : "+"} ${amount.eq(ONE) ? "" : rowName(amount)}R${r + 1}`);
      }
      pivots.push(c);
      r += 1;
      if (r === rows) break;
    }
    return [m, pivots, steps];
  }

  // The starting matrix, then one arrow-and-matrix group per operation with the changed row circled.
  function reduce(matrix, steps, label, bar) {
    if (steps.length > M.MAX_STEPS) throw new Error(`at most ${M.MAX_STEPS} row operations can be drawn at a time`);
    const items = [matrixItem(matrix, label, [], bar)];
    for (const step of steps) {
      const after = M.applyRowOperation(matrix, step);
      const changed = [];
      matrix.forEach((row, i) => { if (!sameRow(row, after[i])) changed.push(`r${i + 1}`); });
      items.push(group({ kind: "arrow", text: stepLabel(step) }, matrixItem(after, "", changed, bar)));
      matrix = after;
    }
    return [items, matrix];
  }

  function rowSteps(raw) {
    const [matrix, bar] = parseAugmented(raw.rows);
    let steps = String(raw.steps ?? "").split(/[;\n]/).map((step) => clip(step, 40)).filter(Boolean).slice(0, M.MAX_STEPS + 1);
    // Reduce the part left of the bar; the right side just follows along.
    if (!steps.length) steps = rrefWithSteps(bar ? matrix.map((row) => row.slice(0, bar)) : matrix)[2];
    const [items] = reduce(matrix, steps, "", bar);
    if (items.length === 1) items.push({ kind: "note", text: "Already in reduced row echelon form." });
    return items;
  }

  function inverse(raw) {
    const matrix = M.parseMatrix(String(raw.rows ?? ""));
    const size = matrix.length;
    if (matrix[0].length !== size) throw new Error("only a square matrix can have an inverse");
    const steps = rrefWithSteps(matrix)[2];
    const unit = identity(size);
    const [items, reduced] = reduce(matrix.map((row, i) => row.concat(unit[i])), steps, "", size);
    items.push(BREAK);
    if (reduced.every((row, i) => sameRow(row.slice(0, size), unit[i]))) {
      items.push(matrixItem(reduced.map((row) => row.slice(size)), "A^{-1} ="));
    } else {
      items.push({ kind: "note", text: "The left side can't become the identity, so this matrix has no inverse." });
    }
    return items;
  }

  function product(raw) {
    const a = M.parseMatrix(String(raw.rows ?? ""));
    const b = M.parseMatrix(String(raw.by ?? ""));
    if (a[0].length !== b.length) {
      throw new Error(`can't multiply a ${a.length}x${a[0].length} matrix by a ${b.length}x${b[0].length} one: `
        + "the first needs as many columns as the second has rows");
    }
    const c = M.multiply(a, b);
    const question = [matrixItem(a), { kind: "op", latex: "\\times" }, matrixItem(b)];
    const answer = [{ kind: "op", text: "=" }, matrixItem(c)];
    const lines = [];
    if (c.length * c[0].length <= MAX_PRODUCT_LINES) {
      for (let i = 0; i < c.length; i += 1) {
        for (let j = 0; j < c[0].length; j += 1) {
          const terms = b.map((row, k) => `${term(a[i][k])} \\cdot ${term(row[j])}`).join(" + ");
          lines.push(BREAK, math(`\\text{row ${i + 1}} \\cdot \\text{col ${j + 1}}: \\quad ${terms} = ${fmt(c[i][j])}`));
        }
      }
    }
    if (!lines.length) return [group(...question, ...answer)];
    // Every entry is worked out before the answer appears.
    return [group(...question), ...lines, BREAK, group(...answer)];
  }

  // The 2x2 picture: where the matrix sends the unit square and the grid, plus any lines through the origin.
  function picture(matrix, caption = "", lines = null, area = false) {
    if (matrix.some((row) => row.some((cell) => abs(cell).n > MAX_TRANSFORM_ENTRY * abs(cell).d))) {
      throw new Error(`the 2x2 picture needs entries within ${MAX_TRANSFORM_ENTRY}`);
    }
    const det = M.determinant(matrix);
    const size = fmt(abs(det));
    const effect = det.isZero() ? "the square is flattened"
      : sign(det) < 0 ? `area \u00d7 ${size}, orientation flipped` : `area \u00d7 ${size}`;
    const item = {
      kind: "transform",
      matrix: matrix.map((row) => row.map(float)),
      // The two columns as text, for the arrow labels.
      columns: [0, 1].map((c) => `(${fmt(matrix[0][c])}, ${fmt(matrix[1][c])})`),
      caption: caption || `det = ${fmt(det)}: ${effect}`,
    };
    if (lines && lines.length) item.lines = lines;
    if (area && !det.isZero()) item.area = `area ${size}`;
    return item;
  }

  function transform(raw) {
    const matrix = twoByTwo(raw, "the 2x2 picture");
    return [matrixItem(matrix), picture(matrix)];
  }

  // The determinant with its working: ad - bc and the area picture for 2x2, cofactors along row 1 for 3x3.
  function determinant(raw) {
    const matrix = M.parseMatrix(String(raw.rows ?? ""));
    const size = matrix.length;
    if (matrix[0].length !== size) throw new Error("only a square matrix has a determinant");
    const det = M.determinant(matrix);
    const items = [matrixItem(matrix)];
    if (size === 2) {
      const [[a, b], [c, d]] = matrix;
      items.push(picture(matrix, "", null, true), BREAK,
        math(`\\det = ${term(a)} \\cdot ${term(d)} - ${term(b)} \\cdot ${term(c)} = ${fmt(det)}`));
    } else if (size === 3) {
      const parts = [];
      for (let j = 0; j < 3; j += 1) {
        const [[p, q], [r, s]] = matrix.slice(1).map((row) => row.filter((_, k) => k !== j));
        let part = matrix[0][j].mul(p.mul(s).sub(q.mul(r)));
        if (j === 1) part = part.neg();
        parts.push(part);
        items.push(BREAK, math(
          `\\text{row 1, col ${j + 1}}: \\quad ${j === 1 ? "-" : "+"} ${term(matrix[0][j])} \\cdot `
          + `(${term(p)} \\cdot ${term(s)} - ${term(q)} \\cdot ${term(r)}) = ${fmt(part)}`,
        ));
      }
      items.push(
        BREAK, math(`\\det = ${parts.map(term).join(" + ")} = ${fmt(det)}`),
        BREAK, { kind: "note", text: "Its size is how much the matrix scales volume; a negative sign means it flips space." },
      );
    } else {
      items.push(BREAK, math(`\\det = ${fmt(det)}`));
    }
    return items;
  }

  // The quadratic formula for the eigenvalues, left as a root when it does not come out as a fraction.
  const rootFormula = (trace, disc) => `\\lambda = \\frac{${trace.isZero() ? "" : `${term(trace)} `}\\pm \\sqrt{${fmt(disc)}}}{2}`;

  // Eigenvalues of a 2x2 matrix from its characteristic polynomial, with the eigenvector lines on the picture.
  function eigen(raw) {
    const matrix = twoByTwo(raw, "the eigenvector picture");
    const [[a, b], [c, d]] = matrix;
    const trace = a.add(d);
    const det = a.mul(d).sub(b.mul(c));
    const disc = trace.mul(trace).sub(int(4).mul(det));
    const two = int(2);
    let poly = "\\lambda^2";
    if (!trace.isZero()) poly += ` ${sign(trace) > 0 ? "-" : "+"} ${abs(trace).eq(ONE) ? "" : rowName(abs(trace))}\\lambda`;
    if (!det.isZero()) poly += ` ${sign(det) > 0 ? "+" : "-"} ${fmt(abs(det))}`;
    const items = [matrixItem(matrix), BREAK, math(`\\det(A - \\lambda I) = ${poly} = 0`)];
    const lines = [];
    const root = wholeRoot(disc);
    if (root) {
      const values = root.isZero() ? [trace.add(root).div(two)] : [trace.add(root).div(two), trace.sub(root).div(two)];
      for (const value of values) {
        const row = [[a.sub(value), b], [c, d.sub(value)]].find(([p, q]) => !p.isZero() || !q.isZero());
        if (!row) {
          items.push(BREAK, math(`\\lambda = ${fmt(value)}`), BREAK, {
            kind: "note", text: "Every vector is an eigenvector: the matrix scales the whole plane by this number.",
          });
          continue;
        }
        const [x, y] = direction(row[1].neg(), row[0]);
        items.push(BREAK, math(`\\lambda = ${fmt(value)}: \\quad v = (${fmt(x)}, ${fmt(y)})`));
        lines.push({ v: [float(x), float(y)], label: `\u03bb = ${fmt(value)}` });
      }
      if (root.isZero() && lines.length) {
        items.push(BREAK, { kind: "note", text: "The eigenvalue is repeated and there is only one eigenvector direction." });
      }
    } else if (sign(disc) > 0) {
      const spread = Math.sqrt(float(disc));
      items.push(BREAK, math(rootFormula(trace, disc)));
      for (const value of [(float(trace) + spread) / 2, (float(trace) - spread) / 2]) {
        // b is never 0 here: a triangular matrix has its eigenvalues on the diagonal.
        const slope = (value - float(a)) / float(b);
        items.push(BREAK, math(`\\lambda \\approx ${approx(value)}: \\quad v \\approx (1, ${approx(slope)})`));
        lines.push({ v: [1, slope], label: `\u03bb \u2248 ${approx(value)}` });
      }
    } else {
      items.push(
        BREAK, math(rootFormula(trace, disc)),
        BREAK, { kind: "note", text: "The number under the root is negative, so there are no real eigenvalues: "
          + "this matrix turns every vector off its own line." },
      );
    }
    const caption = lines.length ? "A vector on a dashed line stays on it: the matrix only scales it by \u03bb." : "";
    items.push(BREAK, picture(matrix, caption, lines));
    return items;
  }

  // Rank, a basis for the column space and for the null space, read off the reduced matrix.
  function spaces(raw) {
    const matrix = M.parseMatrix(String(raw.rows ?? ""));
    const [reduced, pivots] = rrefWithSteps(matrix);
    const width = matrix[0].length;
    const free = Array.from({ length: width }, (_, c) => c).filter((c) => !pivots.includes(c));
    const items = [
      matrixItem(matrix),
      group({ kind: "arrow", text: "reduce" }, matrixItem(reduced, "", pivots.map((p) => `c${p + 1}`))),
      BREAK,
      { kind: "text", text: pivots.length
        ? `Rank ${pivots.length}: the pivots are in column${pivots.length === 1 ? "" : "s"} ${pivots.map((p) => p + 1).join(", ")}.`
        : "Rank 0: there are no pivots." },
    ];
    const columns = pivots.map((p) => matrix.map((row) => row[p]));
    if (columns.length) items.push(BREAK, group(...columns.map((col, i) => column(col, i === 0 ? "Col A = span of" : ""))));
    else items.push(BREAK, { kind: "text", text: "Col A is only the zero vector." });
    const basis = free.map((f) => {
      const vector = Array.from({ length: width }, () => ZERO);
      vector[f] = ONE;
      pivots.forEach((p, i) => { vector[p] = reduced[i][f].neg(); });
      let scale = 1n;
      for (const cell of vector) scale = (scale * cell.d) / gcd(scale, cell.d);
      return vector.map((cell) => cell.mul(new Frac(scale)));
    });
    if (basis.length) items.push(BREAK, group(...basis.map((vector, i) => column(vector, i === 0 ? "Nul A = span of" : ""))));
    else items.push(BREAK, { kind: "text", text: "Nul A is only the zero vector: Ax = 0 has just x = 0." });
    items.push(BREAK, math(`\\text{rank} + \\text{nullity} = ${pivots.length} + ${free.length} = ${width} \\text{ columns}`));
    if (matrix.length === 2 && width === 2 && pivots.length === 1) {
      const into = direction(...columns[0]);
      const gone = direction(...basis[0]);
      items.push(BREAK, picture(matrix, "Everything lands on Col A. Everything on Nul A is sent to 0.", [
        { v: into.map(float), label: "Col A" }, { v: gone.map(float), label: "Nul A" },
      ]));
    }
    return items;
  }

  const KINDS = { row_steps: rowSteps, inverse, product, transform, determinant, eigen, spaces };

  // A whiteboard step for a matrix the user typed in; throws LocalStepError with a reason they can act on.
  function localStep(payload) {
    payload = payload && typeof payload === "object" ? payload : {};
    const kind = String(payload.kind || "").trim().toLowerCase();
    if (!Object.hasOwn(KINDS, kind)) throw new LocalStepError("pick what to draw first");
    const raw = { rows: clip(payload.rows, 600), by: clip(payload.by, 600), steps: clip(payload.steps, 600) };
    if (!raw.rows) throw new LocalStepError("type a matrix first, like 2, 1; 1, 3");
    if (kind === "product" && !raw.by) throw new LocalStepError("type the second matrix too", "by");
    // Each matrix is read on its own first, so a mistake is reported against the field it is in.
    for (const field of kind === "product" ? ["rows", "by"] : ["rows"]) {
      try { parseAugmented(raw[field]); } catch (error) { throw new LocalStepError(error.message, field); }
    }
    let items;
    try {
      items = KINDS[kind](raw);
    } catch (error) {
      throw new LocalStepError(error.message, kind === "row_steps" && raw.steps ? "steps" : "rows");
    }
    const step = { title: TITLES[kind], clear: false, board: "gemini", items };
    if (payload.reveal && REVEAL_KINDS.includes(kind)) step.reveal = true;
    return step;
  }

  // ---- checking the user's own row reduction ------------------------------------------------------
  const CHECK_MAX_OPS = 4;
  const sameMatrix = (a, b) => a.every((row, i) => sameRow(row, b[i]));

  // [1] -> "Row 2", [1, 2] -> "Rows 2 and 3", [0, 1, 2] -> "Rows 1, 2 and 3".
  function rowsNamed(rows) {
    const names = rows.map((row) => String(row + 1));
    if (names.length === 1) return `Row ${names[0]}`;
    return `Rows ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  }

  function echelon(matrix) {
    let last = -1;
    let zeroSeen = false;
    for (const row of matrix) {
      const lead = row.findIndex((cell) => !cell.isZero());
      if (lead < 0) zeroSeen = true;
      else if (zeroSeen || lead <= last) return false;
      else last = lead;
    }
    return true;
  }

  // One step of the user's own row reduction, checked exactly: the matrix before, the row operations they
  // say they did, and the matrix they got. The verdict names the row that is off and never what an entry
  // should be. A correct step comes back with a whiteboard step that adds it to the board.
  // The copy of check_step in backend/whiteboard.py; throws LocalStepError for something that can't be read.
  function checkStep(payload) {
    payload = payload && typeof payload === "object" ? payload : {};
    const raw = { rows: clip(payload.rows, 600), steps: clip(payload.steps, 600), after: clip(payload.after, 600) };
    if (!raw.rows) throw new LocalStepError("type the matrix you had before this step");
    if (!raw.after) throw new LocalStepError("type the matrix you got after this step", "after");
    const parsed = {};
    for (const field of ["rows", "after"]) {
      try { parsed[field] = parseAugmented(raw[field]); } catch (error) { throw new LocalStepError(error.message, field); }
    }
    const [before, beforeBar] = parsed.rows;
    const [after, afterBar] = parsed.after;
    if (after.length !== before.length || after[0].length !== before[0].length) {
      throw new LocalStepError(
        `your new matrix is ${after.length}x${after[0].length} but the one before it is ${before.length}x${before[0].length}`, "after",
      );
    }
    const bar = beforeBar || afterBar;
    const ops = raw.steps.split(/[;\n]/).map((op) => clip(op, 40)).filter(Boolean).slice(0, CHECK_MAX_OPS + 1);
    if (ops.length > CHECK_MAX_OPS) throw new LocalStepError(`check at most ${CHECK_MAX_OPS} row operations at a time`, "steps");
    const asked = Number.parseInt(payload.number, 10);
    const number = Math.max(1, Math.min(99, Number.isFinite(asked) ? asked : 1));
    const said = ops.map(stepLabel).join(", ");
    const wrong = (text) => ({ verdict: "wrong", text, field: "after", done: false });
    let text;
    if (ops.length) {
      let expected = before;
      for (const op of ops) {
        try { expected = M.applyRowOperation(expected, op); } catch (error) { throw new LocalStepError(error.message, "steps"); }
      }
      const off = expected.map((row, i) => i).filter((i) => !sameRow(expected[i], after[i]));
      // A row the operations never touch can only be off because it was copied down wrongly.
      const copied = off.filter((i) => sameRow(expected[i], before[i]));
      const worked = off.filter((i) => !sameRow(expected[i], before[i]));
      const parts = [];
      if (worked.length === 1) {
        const row = worked[0];
        const column = expected[row].findIndex((cell, j) => !cell.eq(after[row][j]));
        parts.push(`Row ${row + 1} isn't what you get from ${said}: its entry in column ${column + 1} is the first one that is off.`);
      } else if (worked.length) {
        parts.push(`${rowsNamed(worked)} aren't what you get from ${said}. Work them out again.`);
      }
      if (copied.length) {
        parts.push(`${rowsNamed(copied)} changed, but ${copied.length === 1 ? "this step leaves it" : "this step leaves them"} alone.`);
      }
      if (parts.length) return wrong(parts.join(" "));
      text = `Step ${number} is right: your matrix is exactly what you get from ${said}.`;
    } else {
      if (sameMatrix(after, before)) return wrong("That is the same matrix as before, so nothing has changed yet.");
      if (!sameMatrix(rrefWithSteps(before)[0], rrefWithSteps(after)[0])) {
        return wrong("No row operations lead from the matrix before to this one, so something slipped in this step. "
          + "Type the operation you did and the row that is off can be pointed out.");
      }
      text = `Step ${number} keeps the matrix row-equivalent, so nothing is lost. `
        + "Type the row operation too and each row can be checked.";
    }
    const left = bar ? after.map((row) => row.slice(0, bar)) : after;
    const done = sameMatrix(rrefWithSteps(left)[0], left);
    if (done) text += " It is in reduced row echelon form, so the reduction is finished.";
    else if (echelon(left)) text += " It is in row echelon form now.";
    const changed = [];
    before.forEach((row, i) => { if (!sameRow(row, after[i])) changed.push(`r${i + 1}`); });
    const items = number === 1 ? [matrixItem(before, "", [], bar)] : [];
    items.push(group({ kind: "arrow", text: said || "your step" }, matrixItem(after, "", changed, bar)));
    const step = { title: number === 1 ? "Your row reduction" : `Your step ${number}`, clear: false, board: "gemini", items };
    return { verdict: "correct", text, done, step };
  }

  return { localStep, checkStep, LocalStepError, KINDS: Object.keys(KINDS), TITLES };
});
