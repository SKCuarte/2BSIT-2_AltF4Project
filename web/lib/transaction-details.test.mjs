import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ReactDOMServer = require("react-dom/server");

const saleDetails = {
  sale: {
    trans_no: "TR000042",
    sales_date: "2026-03-01",
    status: "Active",
  },
  details: [{
    product_id: "P00001",
    product_name: "Desk Lamp",
    unit: "ea",
    quantity: "2.00",
    unit_price: "12.50",
    price_effective_date: "2026-02-01",
    line_amount: "25.00",
    status: "Active",
    product_active: true,
  }],
  total: "25.00",
};

const paymentHistory = {
  sale: {
    trans_no: "TR000042",
    sales_date: "2026-03-01",
    status: "Active",
    customer_id: "CU00001",
    customer_name: "Northwind Office",
    payment_terms: "COD",
  },
  payments: [
    {
      payment_id: "OR000166",
      payment_date: "2026-03-04",
      payment_amount: "30.00",
      status: "Active",
    },
    {
      payment_id: "OR000167",
      payment_date: "2026-03-03",
      payment_amount: "5.00",
      status: "Inactive",
    },
  ],
  balance: {
    sale_total: "25.00",
    total_active_payments: "30.00",
    remaining_balance: "-5.00",
    unresolved_active_amount: false,
    unresolved_price_line_count: 0,
  },
};

function findElement(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  return findElement(node.props?.children, predicate);
}

function inputElements(node) {
  if (Array.isArray(node)) return node.flatMap(inputElements);
  if (!node || typeof node !== "object") return [];
  return [
    ...(node.type === "input" ? [node] : []),
    ...inputElements(node.props?.children),
  ];
}

function findLabelForInput(node, ariaLabel) {
  return findElement(
    node,
    (element) =>
      element.type === "label" &&
      inputElements(element).some(
        (input) => input.props["aria-label"] === ariaLabel
      )
  );
}

function openPaymentForm(render) {
  let tree = render();
  const openButton = findElement(
    tree,
    (node) =>
      node.type === "button" &&
      node.props.className === "um-customer-add"
  );
  assert.ok(openButton);
  openButton.props.onClick();

  tree = render();
  const inputs = inputElements(tree);
  assert.deepEqual(
    inputs.map((input) => input.props["aria-label"]),
    ["Payment Date", "Payment Amount"]
  );
  inputs[0].props.onChange({ target: { value: "2026-03-04" } });
  inputs[1].props.onChange({ target: { value: "12.50" } });
  tree = render();
  const form = findElement(tree, (node) => node.type === "form");
  assert.ok(form);
  return form;
}

function createHarness({
  role = "Admin",
  payments = paymentHistory.payments,
  balance = paymentHistory.balance,
} = {}) {
  const state = [
    saleDetails,
    { ...paymentHistory, payments, balance },
    false,
    "",
    "",
    0,
    false,
    "",
    "",
    "",
    false,
    "",
    {},
    null,
    null,
    null,
    "",
    "all",
  ];
  let stateIndex = 0;
  const hooks = {
    useState(initialValue) {
      const index = stateIndex++;
      return [
        state[index] === undefined ? initialValue : state[index],
        (value) => {
          state[index] =
            typeof value === "function" ? value(state[index]) : value;
        },
      ];
    },
    useEffect() {},
  };
  const sourcePath = fileURLToPath(
    new URL("../components/transaction-details.tsx", import.meta.url)
  );
  const javascript = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: sourcePath,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", javascript)(
    (name) => {
      if (name === "react") return hooks;
      if (name === "next/link") return { default: "a" };
      if (name === "@/lib/product-list") {
        return {
          formatProductPrice: (value) =>
            value === null ? "—" : `$${Number(value).toFixed(2)}`,
          getManilaBusinessDate: () => "2026-03-10",
        };
      }
      return require(name);
    },
    loaded,
    loaded.exports
  );

  function render() {
    stateIndex = 0;
    return loaded.exports.TransactionDetails({
      transno: "TR000042",
      role,
    });
  }

  return { render, state };
}

test("Transaction Details renders sale information, balances, and all history statuses", () => {
  const { render } = createHarness({ role: "User" });
  const html = ReactDOMServer.renderToStaticMarkup(render());

  assert.match(html, /Back to Sales/);
  assert.match(html, /TR000042/);
  assert.match(html, /Transaction Information/);
  assert.match(html, /2026-03-01/);
  assert.match(html, /Northwind Office/);
  assert.match(html, /Customer Payment Terms/);
  assert.match(html, /Desk Lamp/);
  assert.match(html, /Quantity/);
  assert.match(html, /Remaining Balance/);
  assert.match(html, /\$-5\.00/);
  assert.match(html, /OR000166/);
  assert.match(html, /OR000167/);
  assert.match(html, /Inactive/);
});

test("Payment History shows a clear empty state", () => {
  const { render } = createHarness({ payments: [] });
  const html = ReactDOMServer.renderToStaticMarkup(render());

  assert.match(html, /No payments have been recorded for this transaction\./);
});

test("Transaction balance explains when a historical sale price is missing", () => {
  const { render } = createHarness({
    balance: {
      ...paymentHistory.balance,
      sale_total: null,
      remaining_balance: null,
      unresolved_price_line_count: 1,
    },
  });
  const html = ReactDOMServer.renderToStaticMarkup(render());

  assert.match(html, /one or more sale details have no applicable historical price/);
});

test("Payment History shows status counts and administrator-only actions", () => {
  const { render: renderAdmin } = createHarness({ role: "Admin" });
  const adminHtml = ReactDOMServer.renderToStaticMarkup(renderAdmin());
  const adminText = adminHtml.replace(/<!--.*?-->/g, "");
  assert.match(adminText, /Active \(1\)/);
  assert.match(adminText, /Inactive \(1\)/);
  assert.match(adminText, /All \(2\)/);
  assert.match(adminHtml, /aria-label="Edit payment OR000166"/);
  assert.match(adminHtml, /aria-label="Delete payment OR000166"/);
  assert.match(adminHtml, /aria-label="Restore payment OR000167"/);

  const { render: renderUser } = createHarness({ role: "User" });
  const userHtml = ReactDOMServer.renderToStaticMarkup(renderUser());
  assert.doesNotMatch(userHtml, /aria-label="Edit payment/);
  assert.doesNotMatch(userHtml, /aria-label="Delete payment/);
  assert.doesNotMatch(userHtml, /aria-label="Restore payment/);
});

test("Record Payment opens with only its two inputs and submits the existing payload", async () => {
  const { render, state } = createHarness();
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  let request;
  globalThis.window = {
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000099" },
  };
  globalThis.fetch = async (path, options) => {
    request = { path, options };
    return {
      ok: true,
      json: async () => ({ payment: { payment_id: "OR000168" } }),
    };
  };

  try {
    const form = openPaymentForm(render);
    await form.props.onSubmit({ preventDefault() {} });

    assert.equal(request.path, "/api/sales/TR000042/payments");
    assert.equal(request.options.method, "POST");
    assert.equal(
      request.options.headers["Idempotency-Key"],
      "00000000-0000-4000-8000-000000000099"
    );
    assert.deepEqual(JSON.parse(request.options.body), {
      payment_date: "2026-03-04",
      payment_amount: "12.50",
    });
    assert.equal(state[6], false);
    assert.equal(state[4], "Payment recorded.");
    assert.equal(state[5], 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});

test("Editing a payment submits only the existing fields without a recording idempotency key", async () => {
  const { render, state } = createHarness();
  const previousFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (path, options) => {
    request = { path, options };
    return {
      ok: true,
      json: async () => ({ success: true }),
    };
  };

  try {
    const editButton = findElement(
      render(),
      (node) =>
        node.type === "button" &&
        node.props["aria-label"] === "Edit payment OR000166"
    );
    assert.ok(editButton);
    editButton.props.onClick();

    let tree = render();
    const inputs = inputElements(tree);
    assert.deepEqual(inputs.map((input) => input.props["aria-label"]), [
      "Payment Date",
      "Payment Amount",
    ]);
    inputs[0].props.onChange({ target: { value: "2026-03-05" } });
    inputs[1].props.onChange({ target: { value: "31.00" } });
    tree = render();
    const form = findElement(tree, (node) => node.type === "form");
    await form.props.onSubmit({ preventDefault() {} });

    assert.equal(
      request.path,
      "/api/sales/TR000042/payments/OR000166"
    );
    assert.equal(request.options.method, "PUT");
    assert.equal(
      Object.hasOwn(request.options.headers, "Idempotency-Key"),
      false
    );
    assert.deepEqual(JSON.parse(request.options.body), {
      payment_date: "2026-03-05",
      payment_amount: "31.00",
    });
    assert.equal(state[4], "Payment updated.");
    assert.equal(state[5], 1);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("Missing payment RPC error is visible inside the modal", async () => {
  const { render, state } = createHarness();
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  const message =
    "Payment recording is unavailable. Ask an administrator to verify that migration 053_record_payment.sql is installed and the database API schema cache is current.";
  globalThis.window = {
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000099" },
  };
  globalThis.fetch = async () => ({
    ok: false,
    json: async () => ({ error: message }),
  });

  try {
    const form = openPaymentForm(render);
    await form.props.onSubmit({ preventDefault() {} });

    const tree = render();
    const dialog = findElement(
      tree,
      (node) => node.type === "section" && node.props.role === "dialog"
    );
    assert.ok(dialog);
    const alert = findElement(
      dialog,
      (node) => node.type === "p" && node.props.role === "alert"
    );
    assert.ok(alert);
    assert.equal(alert.props.children, message);
    assert.equal(state[11], message);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});

test("General payment API errors are visible inside the modal", async () => {
  const { render, state } = createHarness();
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  const message = "Unable to record this payment. Please try again.";
  globalThis.window = {
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000099" },
  };
  globalThis.fetch = async () => ({
    ok: false,
    json: async () => ({ error: message }),
  });

  try {
    const form = openPaymentForm(render);
    await form.props.onSubmit({ preventDefault() {} });
    const dialog = findElement(
      render(),
      (node) => node.type === "section" && node.props.role === "dialog"
    );
    assert.ok(dialog);
    const alert = findElement(
      dialog,
      (node) => node.type === "p" && node.props.role === "alert"
    );
    assert.ok(alert);
    assert.equal(alert.props.children, message);
    assert.equal(state[11], message);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});

test("Payment validation errors remain beside their corresponding fields", async () => {
  const { render, state } = createHarness();
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  globalThis.window = {
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000099" },
  };
  globalThis.fetch = async () => ({
    ok: false,
    json: async () => ({
      error: "Correct the payment fields and try again.",
      fieldErrors: {
        payment_date: "Enter a valid payment date.",
        payment_amount: "Payment amount must be greater than zero.",
      },
    }),
  });

  try {
    const form = openPaymentForm(render);
    await form.props.onSubmit({ preventDefault() {} });
    const tree = render();

    for (const [label, expectedError] of [
      ["Payment Date", "Enter a valid payment date."],
      ["Payment Amount", "Payment amount must be greater than zero."],
    ]) {
      const field = findLabelForInput(tree, label);
      assert.ok(field);
      const input = inputElements(field)[0];
      assert.equal(input.props["aria-invalid"], true);
      const alert = findElement(
        field,
        (node) => node.type === "p" && node.props.role === "alert"
      );
      assert.ok(alert);
      assert.equal(alert.props.children, expectedError);
    }
    assert.equal(state[12].payment_date, "Enter a valid payment date.");
    assert.equal(
      state[12].payment_amount,
      "Payment amount must be greater than zero."
    );
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});

test("Payment submission locks the form while the request is pending", async () => {
  const { render } = createHarness();
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  let finishRequest;
  let requestCount = 0;
  globalThis.window = {
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000099" },
  };
  globalThis.fetch = () => {
    requestCount += 1;
    return new Promise((resolve) => {
      finishRequest = resolve;
    });
  };

  try {
    const form = openPaymentForm(render);
    const pendingSubmission = form.props.onSubmit({ preventDefault() {} });
    let tree = render();
    const submitButton = findElement(
      tree,
      (node) => node.type === "button" && node.props.type === "submit"
    );
    assert.ok(submitButton);
    assert.equal(submitButton.props.disabled, true);

    const pendingForm = findElement(tree, (node) => node.type === "form");
    await pendingForm.props.onSubmit({ preventDefault() {} });
    assert.equal(requestCount, 1);

    finishRequest({
      ok: true,
      json: async () => ({ payment: { payment_id: "OR000168" } }),
    });
    await pendingSubmission;
    tree = render();
    assert.equal(requestCount, 1);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
  }
});
