<script lang="ts">
  import CodeBlock from "./CodeBlock.svelte";

  const download = `
library(ArctosR)
library(dplyr)
library(ggplot2)
library(maps)
library(sf)

untested  <- import_csv("untested.csv")
positives <- import_csv("positives.csv")

pos_pts <- positives |>
  filter(between(dec_long, -115, -102), between(dec_lat, 31, 42)) |>
  st_as_sf(coords = c("dec_long", "dec_lat"), crs = "WGS84", remove = FALSE)

cand_pts <- untested |>
  filter(between(dec_long, -115, -102), between(dec_lat, 31, 42)) |>
  st_as_sf(coords = c("dec_long", "dec_lat"), crs = "WGS84", remove = FALSE) |>
  mutate(
    nearest = st_nearest_feature(geometry, pos_pts),
    km_to_positive = as.numeric(st_distance(geometry, pos_pts$geometry[nearest], by_element = TRUE)) / 1000,
    nearest_positive = pos_pts$guid[nearest]
  )

near <- cand_pts |> filter(km_to_positive <= 50)
far  <- cand_pts |> filter(km_to_positive > 50)

near |>
  st_drop_geometry() |>
  select(-nearest) |>
  arrange(km_to_positive) |>
  mutate(km_to_positive = round(km_to_positive, 1))

state_map <- st_as_sf(map("state", c("New Mexico", "Arizona", "Colorado", "Utah"), plot = FALSE, fill = TRUE))
p_map <- ggplot() +
  geom_sf(data = state_map, fill = "grey97", color = "grey60") +
  geom_sf(data = far, color = "grey75", size = 0.3) +
  geom_sf(data = near, aes(color = km_to_positive), size = 0.6) +
  geom_sf(data = pos_pts, aes(shape = "Recorded positive"), color = "firebrick", size = 1.4) +
  scale_color_viridis_c(name = "km to nearest\\npositive", direction = -1, limits = c(0, 50),
                        guide = guide_colorbar(order = 1)) +
  scale_shape_manual(name = NULL, values = c("Recorded positive" = 4),
                     guide = guide_legend(order = 2)) +
  labs(title = "Untested Cricetid Tissue near Recorded Orthohantavirus Positives") +
  theme_minimal() +
  theme(plot.title = element_text(hjust = 0.5))
`;
</script>

<svelte:head><title>Examples · Arctos reciprocal relationship portal</title></svelte:head>

<h1>Using Search Data and ArctosR in an R Script</h1>

<CodeBlock code={download} />
