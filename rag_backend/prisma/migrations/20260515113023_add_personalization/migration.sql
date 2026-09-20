-- CreateTable
CREATE TABLE "Personalization" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "base_style" TEXT NOT NULL DEFAULT 'Default',
    "warm" TEXT NOT NULL DEFAULT 'Default',
    "enthusiastic" TEXT NOT NULL DEFAULT 'Default',
    "headers_and_lists" TEXT NOT NULL DEFAULT 'Default',
    "emoji" TEXT NOT NULL DEFAULT 'Default',
    "fast_answers" BOOLEAN NOT NULL DEFAULT true,
    "custom_instructions" TEXT NOT NULL DEFAULT '',
    "nickname" TEXT NOT NULL DEFAULT '',
    "occupation" TEXT NOT NULL DEFAULT '',
    "more_about_me" TEXT NOT NULL DEFAULT '',
    "save_memories" BOOLEAN NOT NULL DEFAULT true,
    "reference_history" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Personalization_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Personalization_user_id_key" ON "Personalization"("user_id");

-- AddForeignKey
ALTER TABLE "Personalization" ADD CONSTRAINT "Personalization_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
