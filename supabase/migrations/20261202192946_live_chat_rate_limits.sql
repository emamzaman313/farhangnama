begin;
alter table private.question_rate_limits drop constraint if exists question_rate_limits_action_check;
alter table private.question_rate_limits add constraint question_rate_limits_action_check
  check (action in ('create','lookup','reply','poll','chat_start','chat_reply','chat_poll','chat_end'));
commit;
