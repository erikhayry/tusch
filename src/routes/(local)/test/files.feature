Feature: Image files in the browser

  @REQ-025
  Scenario Outline: Image files never leak or dangle
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When <action>
    Then <files>

    Examples:
      | action                                                                 | files                                                                 |
      | I generate a new image for panel 1 twice                               | the first image's files are deleted, and the next two images' files are kept |
      | I replace panel 1's image and remove both its variants                 | the files of both images are deleted                                  |
      | I replace panel 1's image and delete panel 1                           | the files of both images are deleted                                  |
      | I replace panel 1's image and delete the comic                         | the files of both images are deleted                                  |
      | I delete the comic's cover                                             | the cover's files are deleted, and panel 1's are kept                 |
      | panel 2's image fails after its first file is written                  | no file is added, and nothing stored changes                          |
      | the AI fails panel 2's image while I use a character reference         | no file is added, and nothing stored changes                          |

  @REQ-036
  Scenario Outline: A missing image file shows a placeholder
    Given <setup>
    When I open <where>
    Then <check>

    Examples:
      | setup                                                   | where      | check                                                                         |
      | I made a comic whose image files the browser lost       | panel 1    | its image shows the missing-image placeholder, drawn darker in the dark colour scheme |
      | I made a comic whose image files the browser lost       | my library | the comic's card shows the missing-image placeholder                         |
      | I made a comic whose image files the browser lost       | the viewer | the cover and panel 1 show the missing-image placeholder, not an empty frame  |
      | my browser stores an example comic from an earlier visit | panel 1    | its image is the example's bundled image                                      |
