Feature: Screenshots

  Baselines are Linux-only: CI renders and compares them; locally these are skipped unless
  PLAYWRIGHT_SCREENSHOTS=1 (docs/rules/testing.md, "Screenshots").

  @REQ-628-1
  Scenario Outline: Every view looks as its baseline
    When I open each view of "<views>" in the <scheme> colour scheme
    Then each looks as its baseline screenshot

    Examples:
      | views              | scheme |
      | every view         | light  |
      | library, comic, settings | dark   |
