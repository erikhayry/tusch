Feature: The editor on a small tablet

  The editor changes layout at 48em of the window, in its script and its CSS alike, so no width
  draws the large screen's frame around the phone's content (#1098).

  @REQ-1098-1
  Scenario Outline: The comic can be seen and pressed at every width
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a <width> px wide screen
    Then the cover and the panels are in sight, with nothing over them
    When I open panel 1
    Then its settings open

    Examples:
      | width |
      | 700   |
      | 704   |
      | 744   |
      | 767   |
      | 768   |
