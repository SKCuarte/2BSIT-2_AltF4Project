This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Dashboard authorization

`proxy.ts` enforces server-side access for protected dashboard pages, module routes, and mapped APIs. `lib/dashboard-access.mjs` loads the authenticated account, role, active module/right catalogue, and explicit grants; `lib/dashboard-policy.mjs` maps routes and checks effective rights. The dashboard pages use the same access helpers, and authorization must not rely on sidebar visibility alone.

When access is denied, protected dashboard-page requests redirect to `/no-access`, while protected API requests return HTTP `403` with a JSON error. If access cannot be verified, the proxy returns `503` rather than allowing the request.

### Module API action checks

The API preflight maps supported REST-style requests to the action names in the rights catalogue. Collection and item reads require a grant in the module; writes require the matching action:

| API route | Methods and required action |
| --- | --- |
| `/api/customers` | `POST` — `ADD` |
| `/api/customers/:id` | `PATCH`/`PUT` — `EDIT`; `DELETE` — `DELETE` |
| `/api/products` and `/api/products/:id` | `POST` — `ADD`; item `PATCH`/`PUT` — `EDIT`; item `DELETE` — `DELETE` |
| `/api/products/:id/prices` and `/api/products/:id/prices/:effectiveDate` | `POST` — `ADD_PRICE`; item `PATCH`/`PUT` — `EDIT_PRICE`; item `DELETE` — `DELETE_PRICE` |
| `/api/human-resources/departments`, `/api/human-resources/jobs`, `/api/human-resources/employees` and their item routes | `POST`, item `PATCH`/`PUT`, and item `DELETE` require the corresponding `ADD_*`, `EDIT_*`, and `DELETE_*` action |
| `/api/human-resources/employees/:employeeId/job-history` and its `/:jobId/:effectiveDate` item route | `GET` — `VIEW_JOB_HISTORY`; collection `POST` — `ADD_JOB_HISTORY`; item `PATCH`/`PUT` — `EDIT_JOB_HISTORY`; item `DELETE` — `DELETE_JOB_HISTORY` |
| `/api/sales` and `/api/sales/:saleId` | `POST` — `ADD_SALE`; item `PATCH`/`PUT` — `EDIT_SALE`; item `DELETE` — `DELETE_SALE` |
| `/api/sales/:saleId/details` and its `/:productId` item route | `GET` — `VIEW_SALE_DETAIL`; collection `POST` — `ADD_SALE_DETAIL`; item `PATCH`/`PUT` — `EDIT_SALE_DETAIL`; item `DELETE` — `DELETE_SALE_DETAIL` |
| `/api/reports/top-customers`, `/api/reports/product-master-list`, `/api/reports/top-products`, `/api/reports/active-employees`, `/api/reports/all-employees`, `/api/reports/employee-job-history`, `/api/reports/top-sales` | `GET`/`HEAD` require that report's matching catalogue action |

Reads for job history, sale details, and named reports require their specific view/report action rather than only module access. `DELETE` actions mean logical deactivation per the ERP guide, not physical row deletion. Unmapped paths and methods fail closed with `403`. When module route handlers are added, they must also enforce the same action before performing data operations.

Run the web test suite with `npm test` from this directory.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
