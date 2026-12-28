-- Company name and job link are optional on every job post; "" means the poster didn't give a company.
ALTER TABLE "jobs" ALTER COLUMN "companyName" SET DEFAULT '';

-- A contact email written in the posting ("send your CV to hr@acme.com"). Not the poster's account email.
ALTER TABLE "jobs" ADD COLUMN "contactEmail" VARCHAR(254);
