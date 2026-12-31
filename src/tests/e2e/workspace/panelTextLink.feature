Feature: A panel's captions and lines

  @REQ-1107-1
  Scenario Outline: A link in a caption doesn't widen the panel's settings
    Given I am editing a panel on a <width> px wide screen
    When I add a caption that is a link of 100 characters
    Then I see the whole link in the panel's settings, on more than one line
    And the panel's settings don't scroll sideways

    Examples:
      | width |
      | 320   |
      | 390   |
      | 1280  |
