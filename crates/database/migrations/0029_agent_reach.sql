-- The only addresses the jobs of an agent connect to, or nothing for anywhere on the internet. Whoever may make the
-- agent says which, as for its look: the policy of the updates of an agent holds for it too.
set local role vera_keeper;

alter table agent add column reach text[] check (cardinality(reach) <= 50);
grant update (reach) on agent to vera_app;

reset role;
