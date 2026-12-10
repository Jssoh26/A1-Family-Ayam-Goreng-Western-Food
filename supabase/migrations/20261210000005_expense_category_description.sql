-- Optional explanatory text for expense categories (shown in the admin).
alter table app.expense_categories
  add column if not exists description text check (description is null or length(description) <= 300);
