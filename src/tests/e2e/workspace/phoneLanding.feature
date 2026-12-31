Feature: Moving a panel on a phone

  @REQ-1110-1
  Scenario Outline: A panel that lands stays inside the screen
    Given I am editing a comic on a <width> px wide screen
    When I move panel 2 to place 1
    Then the page is never wider than the screen while the panel lands

    Examples:
      | width |
      | 320   |
      | 390   |
