// Safe recursive-descent mathematical expression evaluator.
// Strictly avoids eval(), Function(), or arbitrary code execution.

interface Token {
  type: 'number' | 'ident' | 'op' | 'paren' | 'comma';
  value: string;
}

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new Error('Square root of negative number is undefined in real numbers.');
    return Math.sqrt(x);
  },
  abs: (x) => Math.abs(x),
  round: (x, d = 0) => {
    const factor = 10 ** Math.trunc(d);
    return Math.round(x * factor) / factor;
  },
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  min: (...xs) => {
    if (xs.length === 0) throw new Error('min() requires at least 1 argument.');
    return Math.min(...xs);
  },
  max: (...xs) => {
    if (xs.length === 0) throw new Error('max() requires at least 1 argument.');
    return Math.max(...xs);
  },
  log: (x) => {
    if (x <= 0) throw new Error('log() requires a positive number.');
    return Math.log10(x);
  },
  log10: (x) => {
    if (x <= 0) throw new Error('log10() requires a positive number.');
    return Math.log10(x);
  },
  ln: (x) => {
    if (x <= 0) throw new Error('ln() requires a positive number.');
    return Math.log(x);
  },
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  pow: (a, b) => a ** b,
};

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dotCount += 1;
        if (dotCount > 1) throw new Error(`Invalid numeric literal near "${numStr}."`);
        numStr += expr[i];
        i += 1;
      }
      tokens.push({ type: 'number', value: numStr });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/^%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',' });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported character "${ch}" in expression.`);
  }
  return tokens;
}

class Parser {
  private pos = 0;
  private tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const tok = this.tokens[this.pos];
    if (!tok) throw new Error('Unexpected end of mathematical expression.');
    this.pos += 1;
    return tok;
  }

  parse(): number {
    if (this.tokens.length === 0) {
      throw new Error('Expression is empty.');
    }
    const result = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error(`Unexpected token "${this.tokens[this.pos].value}" at position ${this.pos}.`);
    }
    if (!Number.isFinite(result)) {
      throw new Error('Result is not a finite real number.');
    }
    return result;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (this.peek()?.type === 'op' && (this.peek()?.value === '+' || this.peek()?.value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parsePow();
    while (
      this.peek()?.type === 'op' &&
      (this.peek()?.value === '*' || this.peek()?.value === '/' || this.peek()?.value === '%')
    ) {
      const op = this.consume().value;
      const right = this.parsePow();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Division by zero is not allowed.');
      }
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  }

  private parsePow(): number {
    const base = this.parseUnary();
    if (this.peek()?.type === 'op' && this.peek()?.value === '^') {
      this.consume();
      const exp = this.parsePow();
      return base ** exp;
    }
    return base;
  }

  private parseUnary(): number {
    if (this.peek()?.type === 'op' && (this.peek()?.value === '-' || this.peek()?.value === '+')) {
      const op = this.consume().value;
      const val = this.parseUnary();
      return op === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const tok = this.peek();
    if (!tok) throw new Error('Unexpected end of expression.');

    if (tok.type === 'number') {
      this.consume();
      const num = Number(tok.value);
      if (Number.isNaN(num)) throw new Error(`Invalid number "${tok.value}".`);
      return num;
    }

    if (tok.type === 'paren' && tok.value === '(') {
      this.consume();
      const val = this.parseAddSub();
      const closing = this.consume();
      if (closing.type !== 'paren' || closing.value !== ')') {
        throw new Error('Mismatched parentheses.');
      }
      return val;
    }

    if (tok.type === 'ident') {
      this.consume();
      if (this.peek()?.type === 'paren' && this.peek()?.value === '(') {
        const fn = FUNCTIONS[tok.value];
        if (!fn) {
          throw new Error(`Unknown math function "${tok.value}".`);
        }
        this.consume(); // '('
        const args: number[] = [];
        if (!(this.peek()?.type === 'paren' && this.peek()?.value === ')')) {
          args.push(this.parseAddSub());
          while (this.peek()?.type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        const closing = this.consume();
        if (closing.type !== 'paren' || closing.value !== ')') {
          throw new Error(`Missing closing parenthesis in ${tok.value}().`);
        }
        return fn(...args);
      }
      if (tok.value in CONSTANTS) {
        return CONSTANTS[tok.value];
      }
      throw new Error(`Unknown identifier "${tok.value}".`);
    }

    throw new Error(`Unexpected token "${tok.value}".`);
  }
}

export function executeCalculator(args: { expression: string }): {
  expression: string;
  result: number;
  formatted: string;
} {
  const tokens = tokenize(args.expression);
  const parser = new Parser(tokens);
  const result = parser.parse();
  const rounded = Number.isInteger(result) ? result : Number(result.toPrecision(12));
  return {
    expression: args.expression,
    result: rounded,
    formatted: `${args.expression} = ${rounded}`,
  };
}
