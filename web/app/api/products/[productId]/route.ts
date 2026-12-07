import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

type ProductRouteContext = {
  params: Promise<{ productId: string }>;
};

type ProductTransition = "delete" | "restore";

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >
) {
  const status =
    authorization.status === "unauthenticated"
      ? 401
      : authorization.status === "unavailable"
        ? 503
        : 403;

  return NextResponse.json(
    {
      error:
        status === 401
          ? "Sign in to change products."
          : status === 403
            ? "You do not have permission to change products."
            : "Product access is temporarily unavailable.",
    },
    { status }
  );
}

async function productCode(context: ProductRouteContext) {
  const code = (await context.params).productId.trim();
  if (!code || Array.from(code).length > 6 || code.includes("\u0000")) {
    return null;
  }
  return code;
}

function databaseError(operation: ProductTransition, error: unknown) {
  const code =
    typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
      ? error.code
      : "unknown";

  if (code === "42501") {
    return NextResponse.json(
      { error: "You do not have permission to change this product." },
      { status: 403 }
    );
  }
  if (code === "22023") {
    return NextResponse.json(
      { error: "Submit a valid product change request." },
      { status: 400 }
    );
  }
  const message =
    typeof error === "object" && error !== null && "message" in error &&
    typeof error.message === "string"
      ? error.message
      : error instanceof Error
        ? error.message
        : "unknown";
  console.error(`Product ${operation} RPC failed:`, { code, message });
  return NextResponse.json(
    {
      error:
        operation === "delete"
          ? "Unable to delete this product. Please try again or contact support."
          : "Unable to restore this product. Please try again or contact support.",
    },
    { status: 503 }
  );
}

async function transitionProduct(
  authorization: Extract<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >,
  code: string,
  isDeleted: boolean,
  operation: ProductTransition
) {
  if (!authorization.authUserId) {
    console.error("Product transition was denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Product access is temporarily unavailable." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("set_product_deleted", {
      p_prodcode: code,
      p_is_deleted: isDeleted,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return databaseError(operation, error);
  }

  if (result.error) {
    return databaseError(operation, result.error);
  }
  if (result.data === false) {
    return NextResponse.json(
      {
        error:
          operation === "delete"
            ? "Product not found or is no longer active."
            : "Product not found or is no longer inactive.",
      },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error("Product transition RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to change this product. Please try again or contact support." },
      { status: 503 }
    );
  }

  return NextResponse.json({ product_id: code });
}

export async function DELETE(
  _request: Request,
  context: ProductRouteContext
) {
  const authorization = await requireRight("PRODUCT", "DELETE");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const code = await productCode(context);
  if (!code) {
    return NextResponse.json(
      { error: "Enter a valid product code." },
      { status: 400 }
    );
  }

  return transitionProduct(authorization, code, true, "delete");
}

export async function PATCH(
  request: Request,
  context: ProductRouteContext
) {
  const authorization = await requireRight("PRODUCT", "DELETE");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only administrators can restore products." },
      { status: 403 }
    );
  }

  const contentType = request.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof TypeError) {
        return NextResponse.json(
          { error: "Submit a valid restore request." },
          { status: 400 }
        );
      }
      throw error;
    }
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      !("is_deleted" in body) ||
      body.is_deleted !== false
    ) {
      return NextResponse.json(
        { error: "Submit a valid restore request." },
        { status: 400 }
      );
    }
  }

  const code = await productCode(context);
  if (!code) {
    return NextResponse.json(
      { error: "Enter a valid product code." },
      { status: 400 }
    );
  }

  return transitionProduct(authorization, code, false, "restore");
}
