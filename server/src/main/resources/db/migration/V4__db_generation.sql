-- Save-point counter for the rollback guard (DatabaseGeneration): raised at every start, every few
-- minutes and on shutdown, and mirrored into tourgaze.generation next to the database file. A
-- database that is behind that file fell back to an older state, and TourGaze refuses to start.
create table db_generation (id integer not null, generation bigint not null, updated_at timestamp(6) with time zone not null, primary key (id));
insert into db_generation (id, generation, updated_at) values (1, 0, current_timestamp);
