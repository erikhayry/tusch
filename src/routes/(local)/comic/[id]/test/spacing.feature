Feature: Spacing on the comic page

  @REQ-471-1
  Scenario Outline: Nothing on the comic page touches the next thing at <width> px
    Given I made a comic from the article "https://example.com/article"
    When I look at its comic page at <width> px
    Then the title, its count line and the Edit title button don't touch
    And nothing in the Cover and Comic settings cards touches the next thing
    And nothing in the image card of its first panel's page touches the next thing

    Examples:
      | width |
      | 1280  |
      | 320   |
