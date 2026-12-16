Feature: The viewer shows the image variant that fits the screen

  @REQ-103-5
  Scenario Outline: The viewer shows the panel image variant that fits the screen
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "<format>"
    And I created the first panel's image
    When I open the viewer on a <screen> screen
    Then panel 1 shows its <variant> image<how>

    Examples:
      | format                 | screen    | variant   | how            |
      | Portrait and landscape | landscape | landscape | , from a picture |
      | Portrait and landscape | portrait  | portrait  | , from a picture |
      | Portrait only          | landscape | portrait  |                |
      | Portrait only          | portrait  | portrait  |                |
      | Landscape only         | landscape | landscape |                |
      | Landscape only         | portrait  | landscape |                |

  @REQ-280-2
  Scenario Outline: The viewer shows the cover variant that fits the screen
    Given I made a comic from the article "https://example.com/article"
    And its cover has <cover>
    When I open the viewer on a <screen> screen
    Then the cover shows its <variant> image

    Examples:
      | cover                              | screen    | variant   |
      | a portrait and a landscape variant | landscape | landscape |
      | a portrait and a landscape variant | portrait  | portrait  |
      | only a portrait variant            | landscape | portrait  |
      | only a portrait variant            | portrait  | portrait  |
