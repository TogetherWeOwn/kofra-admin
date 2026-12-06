# FAQ

## Why does every page say it shows sample data?

The app is running with `DATA_SOURCE=mock`. The figures are generated in the exact shapes of the storage service's admin endpoints until those are deployed.

## Why is a figure marked stale?

Its last read failed. The page keeps the last good value and marks it until a read succeeds.

## Why does an alert I acknowledged need acknowledging again?

An acknowledgement applies to the alert's current run. When the alert fires again, it is a new run and needs a new acknowledgement.

## Why did a page stop refreshing?

Refreshing pauses while the tab is hidden, while polling is paused, and when the network is down or the Access session has ended. Reload the page to sign in again.
