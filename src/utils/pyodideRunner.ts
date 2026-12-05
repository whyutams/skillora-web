export interface PyodideRunResult {
  output: string;
  error?: string;
  executionMode: "pyodide";
}

interface PyodideProxy {
  globals: {
    set: (key: string, value: unknown) => void;
    get: (key: string) => unknown;
    delete: (key: string) => void;
  };
  runPythonAsync: (code: string) => Promise<unknown>;
}

declare global {
  interface Window {
    loadPyodide?: (config?: { indexURL?: string }) => Promise<PyodideProxy>;
  }
}

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/";
const PYODIDE_SCRIPT_URL = `${PYODIDE_INDEX_URL}pyodide.js`;

let pyodideInstancePromise: Promise<PyodideProxy> | null = null;

function loadPyodideScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Pyodide hanya berjalan di browser"));
  }
  if (typeof window.loadPyodide === "function") {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PYODIDE_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(new Error("Gagal memuat skrip Pyodide dari CDN")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = PYODIDE_SCRIPT_URL;
    script.async = true;
    const timeoutId = window.setTimeout(() => {
      reject(new Error("Waktu muat runtime Python browser habis"));
    }, 15000);

    script.onload = () => {
      window.clearTimeout(timeoutId);
      resolve();
    };
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      reject(new Error("Tidak dapat terhubung ke runtime Python CDN"));
    };
    document.head.appendChild(script);
  });
}

export async function getPyodideInstance(): Promise<PyodideProxy> {
  if (!pyodideInstancePromise) {
    pyodideInstancePromise = (async () => {
      await loadPyodideScript();
      if (typeof window.loadPyodide !== "function") {
        throw new Error("Inisialisasi loadPyodide gagal");
      }
      return await window.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
    })().catch((err) => {
      pyodideInstancePromise = null;
      throw err;
    });
  }
  return pyodideInstancePromise;
}

export function isPyodideReady(): boolean {
  return pyodideInstancePromise !== null;
}

export async function runPythonWithPyodide(
  code: string,
  stdinText = ""
): Promise<PyodideRunResult> {
  const pyodide = await getPyodideInstance();
  const inputLines = stdinText ? stdinText.replace(/\r/g, "").split("\n") : [];

  pyodide.globals.set("__skillora_user_code__", code);
  pyodide.globals.set("__skillora_inputs_raw__", JSON.stringify(inputLines));

  const wrapperPython = `
import sys, io, builtins, json, traceback

_stdout_buf = io.StringIO()
_stderr_buf = io.StringIO()
_orig_stdout = sys.stdout
_orig_stderr = sys.stderr
_orig_input = builtins.input
_input_queue = json.loads(__skillora_inputs_raw__)
_exec_error = ""

def _skillora_input(prompt=""):
    if prompt:
        _stdout_buf.write(str(prompt))
    if len(_input_queue) > 0:
        return str(_input_queue.pop(0))
    return ""

sys.stdout = _stdout_buf
sys.stderr = _stderr_buf
builtins.input = _skillora_input

try:
    _ns = {"__name__": "__main__"}
    exec(compile(__skillora_user_code__, "main.py", "exec"), _ns)
except Exception:
    _exec_error = traceback.format_exc()
finally:
    sys.stdout = _orig_stdout
    sys.stderr = _orig_stderr
    builtins.input = _orig_input

json.dumps({
    "stdout": _stdout_buf.getvalue(),
    "stderr": _stderr_buf.getvalue(),
    "error": _exec_error
})
`;

  try {
    const rawResult = await pyodide.runPythonAsync(wrapperPython);
    const parsed = JSON.parse(String(rawResult || "{}")) as {
      stdout?: string;
      stderr?: string;
      error?: string;
    };

    const stdout = parsed.stdout || "";
    const stderr = parsed.stderr || "";
    const error = parsed.error || "";

    if (error || stderr) {
      const combinedErr = [stderr.trim(), error.trim()].filter(Boolean).join("\n");
      return {
        output: stdout,
        error: combinedErr,
        executionMode: "pyodide",
      };
    }

    return {
      output: stdout,
      executionMode: "pyodide",
    };
  } finally {
    try {
      pyodide.globals.delete("__skillora_user_code__");
      pyodide.globals.delete("__skillora_inputs_raw__");
    } catch {
      // abaikan pembersihan global yang tidak tersedia
    }
  }
}

