# The Royal Dot

A responsive Next.js website for The Royal Dot Banquet & Resort in Puranpur, Pilibhit. Booking enquiries are validated by a Next.js route handler and saved to MongoDB.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `MONGODB_URI` to your MongoDB connection string. `MONGODB_DB` is optional and defaults to `the_royal_dot`.
3. Start the development server with `npm run dev`, then visit [http://localhost:3000](http://localhost:3000).

Booking requests are stored in the `booking_requests` collection. The enquiry form supports full-property, rooms, full or half hall, and lawn requests. The extended lawn option is only accepted alongside a lawn booking. Requests are enquiries, not confirmed reservations.

## Staff portal

Visit `/admin/login` to access the staff portal.

Set `AUTH_SECRET` to a long random value. For the first administrator login, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env.local`, then sign in at `/admin/login`. Remove the bootstrap variables after the administrator account has been created.

Administrators can view enquiries, assign private costs, manage booking status and notes, and create Admin or Front Desk Officer accounts. Front Desk Officers can view private costs and update customer-facing booking status and internal notes, but cannot change pricing or create team accounts.

Staff accounts are stored in the `staff_users` MongoDB collection. Pricing is stored with `booking_requests` and is never returned by the public booking API.

## Checks

- `npm run lint`
- `npm run build`
