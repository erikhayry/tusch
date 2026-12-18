Feature: The width of each page

  @REQ-330-1
  Scenario Outline: The wide container is 1900 px and shares its edges with the header
    When I open <view> on a <width> px wide screen
    Then <check>

    Examples:
      | view       | width | check                                                                               |
      | my library | 2400  | the main content is 1900 px wide and centred, and the header bar has the same edges |
      | my library | 1280  | the main content fills the window                                                   |

  @REQ-330-2
  Scenario Outline: The viewer and settings keep their own width caps
    Given I made a comic from the article "https://example.com/article"
    When I open <view> on a 2400 px wide screen
    Then <check>

    Examples:
      | view     | check                           |
      | Settings | the settings form is 45rem wide |
