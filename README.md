# SmartRoster --- Smart Workforce & Roster Management

**SmartRoster** is a web-based workforce management application for
operations teams. It brings employee management, team structure, work
eligibility, leave and availability planning, roster generation, and
staffing coverage monitoring into one platform.

The goal is to make monthly workforce scheduling more organized,
consistent, and easier to review---while applying the organization's
operating rules and employee availability constraints.

------------------------------------------------------------------------

## Table of Contents

-   [Key Features](#key-features)
-   [How Roster Generation Works](#how-roster-generation-works)
-   [Technology Stack](#technology-stack)
-   [Application Modules](#application-modules)
-   [Getting Started](#getting-started)
-   [Environment Variables](#environment-variables)
-   [Database Setup](#database-setup)
-   [Clerk Webhook Setup](#clerk-webhook-setup)
-   [Production Deployment](#production-deployment)
-   [Project Structure](#project-structure)
-   [Security](#security)
-   [Author](#author)

------------------------------------------------------------------------

## Key Features

### 1. Employee Management

-   Create, update, view, and manage employee records.
-   Maintain employee code, name, email, contact details, status, and
    pod.
-   Link an employee record with a Clerk login account through the
    invitation workflow.

### 2. Organizational Management

-   Create and manage pods, brands, and processes.
-   Assign pod leads.
-   Define which employees are eligible to work on specific
    brand-process combinations.

### 3. Leave & Availability Management

-   Submit and review leave requests.
-   Support planned leave, sick leave, and comp-off request types.
-   Configure recurring weekly offs for employees.
-   Maintain company holidays.
-   Record date-specific employee availability or unavailability.

### 4. Operating Rules

-   Configure operating days for each brand-process combination.
-   Set minimum staffing requirements for each day of the week.
-   Define whether a process operates on company holidays.

### 5. Monthly Roster Management

-   Create and generate monthly rosters.
-   Generate assignments using employee eligibility and scheduling
    constraints.
-   Preserve manual assignments when regenerating a draft roster.
-   Replace automatic assignments manually, subject to validation.
-   Publish completed rosters.
-   Keep published rosters read-only through the application's roster
    workflow.

### 6. Coverage Monitoring

-   Review staffing coverage for the latest generated roster.
-   Identify dates and brand-process combinations that do not meet
    configured minimum staffing.
-   View the number of missing staff against operating requirements.

### 7. Authentication & Role-Based Access

-   Sign in and sign up using Clerk.
-   Support Admin, Pod Lead, and Employee roles.
-   Apply server-side role checks to protected application operations.
-   Use a verified Clerk webhook to link invited users to employee
    records.

------------------------------------------------------------------------

## How Roster Generation Works

The roster generator uses the information configured in SmartRoster,
including:

-   Active employees
-   Employee-to-brand-and-process eligibility
-   Weekly offs
-   Approved leave requests
-   Date-specific unavailability
-   Brand and process operating rules
-   Company holidays
-   Minimum staffing requirements
-   Existing manual assignments in a draft roster

The generator creates assignments only when the configured rules and
employee constraints allow it. It also reports coverage gaps and
configuration issues so that an administrator can review them.

### Default Shift

The current default roster shift is:

  Setting                Value
  ---------------------- ------------
  Shift start            09:00 AM
  Shift end              06:00 PM
  Break                  60 minutes
  Net working duration   8 hours

These are the application's current default values and can be adjusted
through the roster configuration where supported.

------------------------------------------------------------------------

## Technology Stack

  Area             Technology
  ---------------- --------------------
  Framework        Next.js App Router
  Language         TypeScript
  UI               React
  Styling          Tailwind CSS
  Database         PostgreSQL
  ORM              Prisma
  Authentication   Clerk
  Deployment       Vercel

------------------------------------------------------------------------

## Application Modules

  Module            Purpose
  ----------------- ----------------------------------------------------
  Dashboard         Role-aware workforce and roster overview
  Employees         Employee records and account linking
  Pods              Team and pod-lead management
  Brands            Brand management
  Processes         Process management
  Assignments       Employee eligibility for brands and processes
  Leaves            Leave requests and review workflow
  Weekly Offs       Recurring weekly-off configuration
  Holidays          Company holiday management
  Availability      Date-specific employee availability
  Operating Rules   Operating days and minimum staffing
  Rosters           Monthly generation, manual editing, and publishing

------------------------------------------------------------------------

## Getting Started

### Prerequisites

Make sure the following are installed or available:

-   Node.js (LTS recommended)
-   npm
-   PostgreSQL database
-   Clerk application

### 1. Clone the repository

``` bash
git clone https://github.com/mayankpandey131/SmartRoster.git
cd SmartRoster
```

### 2. Install dependencies

``` bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the root directory and add the environment
variables listed below. Replace the example values with credentials from
your own PostgreSQL and Clerk projects.

### 4. Set up Prisma

Apply the migrations included in the repository and generate the Prisma
client:

``` bash
npx prisma migrate deploy
npx prisma generate
```

For a brand-new development database where migrations have not yet been
created, first review the Prisma schema and create the initial migration
using your development workflow.

### 5. Run the development server

``` bash
npm run dev
```

Open <http://localhost:3000> in your browser.

### 6. Create a production build

``` bash
npm run build
```

------------------------------------------------------------------------

## Environment Variables

Example `.env` configuration:

``` env
DATABASE_URL="your_postgresql_connection_string"

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="your_clerk_publishable_key"
CLERK_SECRET_KEY="your_clerk_secret_key"

NEXT_PUBLIC_CLERK_SIGN_IN_URL="/sign-in"
NEXT_PUBLIC_CLERK_SIGN_UP_URL="/sign-up"
NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL="/"
NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL="/"

CLERK_WEBHOOK_SIGNING_SECRET="your_clerk_webhook_signing_secret"
```

**Important:** These are placeholders, not working credentials. Never
commit your actual `.env` file or share secret keys publicly.

------------------------------------------------------------------------

## Clerk Webhook Setup

SmartRoster provides the following webhook endpoint:

``` text
/api/webhooks/clerk
```

Configure the endpoint in your Clerk Dashboard using your deployed
application URL:

``` text
https://your-domain.com/api/webhooks/clerk
```

Subscribe to these events:

-   `user.created`
-   `user.updated`

Add the endpoint's signing secret to `CLERK_WEBHOOK_SIGNING_SECRET`.

The webhook verifies the incoming Clerk event before processing it. It
links a Clerk account to an employee record when the expected employee
metadata is present, the primary email is verified, and the email
matches the employee record.

For local webhook testing, use a secure tunnel and the signing secret
generated for that webhook endpoint.

------------------------------------------------------------------------

## Production Deployment

SmartRoster can be deployed to Vercel.

1.  Push the project to GitHub.
2.  Import the repository into Vercel.
3.  Add the production environment variables in Vercel Project Settings.
4.  Configure a production PostgreSQL database and set its connection
    string.
5.  Configure the Clerk production instance and its production keys.
6.  Configure the Clerk webhook endpoint and signing secret for the
    deployed domain.
7.  Apply database migrations as part of the production release process.
8.  Deploy the application and test sign-in, role permissions, employee
    account linking, and roster workflows.

**Before going live:** Do not use development Clerk credentials in
production. Verify that the production database, webhook, and
authentication configuration are all correct.

------------------------------------------------------------------------

## Project Structure

The following is a simplified overview of the main application folders:

``` text
smart-roster/
├── app/
│   ├── api/                 # Backend API routes
│   ├── assignments/         # Employee eligibility management
│   ├── availability/        # Employee availability
│   ├── brands/              # Brand management
│   ├── employees/           # Employee management
│   ├── holidays/             # Holiday management
│   ├── leaves/               # Leave management
│   ├── operating-rules/      # Operating rules
│   ├── pods/                 # Pod management
│   ├── processes/            # Process management
│   ├── rosters/              # Roster management
│   ├── sign-in/              # Clerk sign-in
│   ├── sign-up/              # Clerk sign-up
│   └── page.tsx              # Dashboard
├── components/               # Shared UI components
├── lib/                      # Prisma and authorization utilities
├── prisma/
│   └── schema.prisma         # Database schema
├── public/                   # Static assets
├── .env                      # Local environment variables (do not commit)
└── package.json
```

------------------------------------------------------------------------

## Security

-   Keep `.env` and all secret credentials out of Git.
-   Never expose the Clerk secret key or webhook signing secret in
    client-side code.
-   Use separate credentials for development and production.
-   Enforce authorization on the server for protected operations.
-   Verify Clerk webhook signatures before processing webhook events.
-   Grant users only the access required for their role.

------------------------------------------------------------------------

## Author

**Mayank Pandey**

-   GitHub: [@mayankpandey131](https://github.com/mayankpandey131)
-   Repository:
    [SmartRoster](https://github.com/mayankpandey131/SmartRoster)

------------------------------------------------------------------------

## License

No open-source license has been added to this repository yet. Unless a
license is added, all rights are reserved by the author.
