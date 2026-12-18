import ast
import math
import operator
from typing import Dict, Any

_BINARY_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}

_UNARY_OPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}

_FUNCTIONS = {
    "sqrt": math.sqrt,
    "abs": abs,
    "round": round,
    "floor": math.floor,
    "ceil": math.ceil,
    "min": min,
    "max": max,
    "log": math.log10,
    "log10": math.log10,
    "ln": math.log,
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
}

_CONSTANTS = {"pi": math.pi, "e": math.e}


def _eval_ast(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_ast(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.Name):
        ident = node.id.lower()
        if ident in _CONSTANTS:
            return _CONSTANTS[ident]
        raise ValueError(f"Unknown identifier '{node.id}'")
    if isinstance(node, ast.BinOp) and type(node.op) in _BINARY_OPS:
        left = _eval_ast(node.left)
        right = _eval_ast(node.right)
        if isinstance(node.op, (ast.Div, ast.Mod)) and right == 0:
            raise ZeroDivisionError("Division by zero is not allowed.")
        return float(_BINARY_OPS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
        return float(_UNARY_OPS[type(node.op)](_eval_ast(node.operand)))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        fname = node.func.id.lower()
        if fname not in _FUNCTIONS:
            raise ValueError(f"Disallowed function '{node.func.id}'")
        args = [_eval_ast(a) for a in node.args]
        return float(_FUNCTIONS[fname](*args))
    raise ValueError(f"Unsupported expression syntax: {type(node).__name__}")


def run_calculator(expression: str) -> Dict[str, Any]:
    normalized = expression.replace("^", "**")
    tree = ast.parse(normalized, mode="eval")
    value = _eval_ast(tree)
    return {
        "expression": expression,
        "result": int(value) if value.is_integer() else round(value, 10),
        "formatted": f"{expression} = {value}",
    }
