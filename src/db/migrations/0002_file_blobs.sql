CREATE TABLE "file_blobs" (
	"key" text NOT NULL,
	"part" integer NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "file_blobs_key_part_pk" PRIMARY KEY("key","part")
);
