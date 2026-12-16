Feature: The width of each page

  @REQ-330-2
  Scenario Outline: The viewer and settings keep their own width caps
    Given I made a comic from the article "https://example.com/article"
    When I open <view> on a 2400 px wide screen
    Then <check>

    Examples:
      | view       | check                                                   |
      | the viewer | the main content and the reader bar are 70rem wide      |
      | Settings   | the settings form is 45rem wide                         |

  @REQ-330-3
  Scenario Outline: On wide screens only the main column grows
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait only"
    And I generated an image for panel 1
    When I open <view> on a 2400 px wide screen
    Then <check>

    Examples:
      | view            | check                                                        |
      | the comic page  | the side column is 22rem wide and the main column takes the rest |
      | its first panel | the panel image column is 20rem wide                         |
