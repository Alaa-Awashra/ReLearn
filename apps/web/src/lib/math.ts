/** Bounded arithmetic validation for downloaded questions. No eval or code execution. */
const digits = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
const normalize = (value: string) => value.replace(/[٠-٩۰-۹]/g, char => String(digits.indexOf(char) % 10))
  .replace(/٫/g, ".").replace(/\s+/g, "");
const max = 1_000_000_000_000n;
type Rational = { n: bigint; d: bigint };
const abs = (value: bigint) => value < 0n ? -value : value;
function rational(n: bigint, d: bigint): Rational {
  if (d === 0n) throw new Error("division by zero");
  if (d < 0n) { n = -n; d = -d; }
  let a = abs(n), b = d;
  while (b) [a, b] = [b, a % b];
  n /= a; d /= a;
  if (abs(n) > max || d > max) throw new Error("too large");
  return { n, d };
}
function arithmetic(expression: string): Rational {
  if (expression.length > 60 || !/^[0-9+\-*/().]+$/.test(expression) || expression.includes("**")) throw new Error("invalid");
  const tokens = expression.match(/\d+(?:\.\d+)?|[()+\-*/]/g) || [];
  if (tokens.join("") !== expression || tokens.length > 32) throw new Error("invalid");
  let index = 0;
  function factor(depth: number): Rational {
    if (depth > 12) throw new Error("too deep");
    const token = tokens[index++];
    if (token === "+") return factor(depth + 1);
    if (token === "-") { const value = factor(depth + 1); return { n: -value.n, d: value.d }; }
    if (token === "(") {
      const value = sum(depth + 1);
      if (tokens[index++] !== ")") throw new Error("unclosed");
      return value;
    }
    if (!token || !/^\d+(?:\.\d+)?$/.test(token)) throw new Error("invalid number");
    const [whole, decimal] = token.split(".");
    return decimal ? rational(BigInt(whole + decimal), 10n ** BigInt(decimal.length)) : rational(BigInt(whole), 1n);
  }
  function product(depth: number): Rational {
    let value = factor(depth + 1);
    while (tokens[index] === "*" || tokens[index] === "/") {
      const operation = tokens[index++], right = factor(depth + 1);
      value = operation === "*" ? rational(value.n * right.n, value.d * right.d)
        : rational(value.n * right.d, value.d * right.n);
    }
    return value;
  }
  function sum(depth: number): Rational {
    let value = product(depth + 1);
    while (tokens[index] === "+" || tokens[index] === "-") {
      const operation = tokens[index++], right = product(depth + 1);
      value = operation === "+" ? rational(value.n * right.d + right.n * value.d, value.d * right.d)
        : rational(value.n * right.d - right.n * value.d, value.d * right.d);
    }
    return value;
  }
  const result = sum(0);
  if (index !== tokens.length) throw new Error("trailing input");
  return result;
}

export function checkMathAnswer(expected: string, submitted: string): boolean {
  const a = normalize(submitted), b = normalize(expected);
  if (a === b && !/^[0-9+\-*/().]+$/.test(a)) return true;
  try {
    const left = arithmetic(a), right = arithmetic(b);
    return left.n === right.n && left.d === right.d;
  } catch { return false; }
}
