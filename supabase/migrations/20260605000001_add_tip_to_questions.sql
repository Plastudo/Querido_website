-- Add optional tip column to questions table
ALTER TABLE questions ADD COLUMN IF NOT EXISTS tip TEXT DEFAULT NULL;
