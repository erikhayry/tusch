Feature: Pictures no comic uses

  A picture that was never kept takes no space in the browser (#1100).

  @REQ-1100-1
  Scenario: Files left by an interrupted save are removed
    Given a comic with a drawn picture
    And the browser holds a picture file that no comic and no saved style uses
    When I open Tusch
    Then that file is gone
    And the comic's picture and the saved styles' pictures still show

  @REQ-1100-2
  Scenario: A picture being saved in another tab is kept
    Given a picture is being drawn and saved in one tab
    When I open Tusch in another tab
    Then the first tab's picture is saved and shows

  @REQ-1100-3
  Scenario Outline: Nothing is removed while something saved can't be read
    Given a comic with a drawn picture and a saved style with a picture
    And <stored> in the browser can't be read
    When I open Tusch
    Then every picture file is still in the browser

    Examples:
      | stored           |
      | the saved comics |
      | the saved styles |
      | one saved style  |
