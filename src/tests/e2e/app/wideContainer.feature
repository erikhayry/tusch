Feature: The width of each page

  @REQ-330-1
  Scenario Outline: My library uses the whole width beside its side panel
    When I open my library on a <width> px wide screen
    Then <check>

    Examples:
      | width | check                                                                                |
      | 2400  | the side panel is at the window's left edge, and the comics are at most 1900 px wide |
      | 1280  | the comics fill the window beside the side panel                                     |

  @REQ-330-2
  Scenario Outline: The viewer and settings keep their own width caps
    Given I made a comic from the article "https://example.com/article"
    When I open <view> on a 2400 px wide screen
    Then <check>

    Examples:
      | view     | check                           |
      | Settings | the settings form is 45rem wide |
